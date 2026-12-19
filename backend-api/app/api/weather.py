"""Server-side weather proxy for South Caloocan citizen advisories."""

from __future__ import annotations

import asyncio
import html
import logging
import re
import time
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import httpx
from fastapi import APIRouter


router = APIRouter()
logger = logging.getLogger(__name__)

AWS_URL = "https://bagong.pagasa.dost.gov.ph/automated-weather-station"
OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
CACHE_TTL_SECONDS = 15 * 60
AWS_SITE_NAME = "Science Garden, Quezon City"
AWS_SITE_ID = "98"
SCOPE = "South Caloocan and vicinity"
try:
    FORECAST_TIMEZONE = ZoneInfo("Asia/Manila")
except ZoneInfoNotFoundError:
    # Asia/Manila has no DST transitions. Keep the API bootable on Windows or
    # minimal containers while tzdata is being installed by the environment.
    FORECAST_TIMEZONE = timezone(timedelta(hours=8), name="Asia/Manila")

OPEN_METEO_PARAMS = {
    "latitude": 14.657,
    "longitude": 120.990,
    "timezone": "Asia/Manila",
    "forecast_days": 3,
    "hourly": "temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m",
    "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum",
}

_cache: dict[str, dict[str, Any]] = {}
_cache_lock = asyncio.Lock()
_source_locks = {
    "pagasa_aws": asyncio.Lock(),
    "open_meteo": asyncio.Lock(),
}


def _timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def _cached(source: str) -> Any:
    entry = _cache.get(source)
    payload = entry.get("payload") if entry else None
    if source == "pagasa_aws" and (not isinstance(payload, dict) or payload.get("site_id") != AWS_SITE_ID or not any(payload.get(key) is not None for key in ("temperature_c", "humidity_percent", "precipitation_mm_hr", "pressure_hpa"))):
        return None
    return payload


async def _save_cache(source: str, payload: Any) -> None:
    async with _cache_lock:
        _cache[source] = {"payload": payload, "cached_at": _timestamp(), "monotonic": time.monotonic()}


def _cache_is_fresh(source: str) -> bool:
    entry = _cache.get(source)
    return bool(entry and _cached(source) is not None and time.monotonic() - entry["monotonic"] < CACHE_TTL_SECONDS)


def _clean_text(value: str) -> str:
    value = re.sub(r"<[^>]+>", " ", value)
    return re.sub(r"\s+", " ", html.unescape(value)).strip()


def _number_after(text: str, labels: tuple[str, ...]) -> float | None:
    label_pattern = "|".join(re.escape(label) for label in labels)
    match = re.search(rf"(?:{label_pattern})\s*[:=\-]?\s*(-?\d+(?:\.\d+)?)", text, re.IGNORECASE)
    return float(match.group(1)) if match else None


def _number_from_cell(value: str) -> float | None:
    match = re.search(r"-?\d+(?:\.\d+)?", value)
    return float(match.group(0)) if match else None


class _PagasaTableParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.rows: list[list[str]] = []
        self._row: list[str] | None = None
        self._cell: list[str] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag = tag.lower()
        if tag == "tr":
            self._row = []
        elif self._row is not None and tag in {"td", "th"}:
            self._cell = []

    def handle_data(self, data: str) -> None:
        if self._cell is not None:
            self._cell.append(data)

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in {"td", "th"} and self._row is not None and self._cell is not None:
            self._row.append(_clean_text("".join(self._cell)))
            self._cell = None
        elif tag == "tr" and self._row is not None:
            if self._row:
                self.rows.append(self._row)
            self._row = None


def _timestamp_after(text: str) -> str | None:
    match = re.search(
        r"(?:last\s*updated|updated|observation(?:\s*time)?|date\s*/\s*time)\s*[:=\-]?\s*([^|;]{5,80})",
        text,
        re.IGNORECASE,
    )
    return match.group(1).strip() if match else None


def _parse_pagasa(html_body: str) -> dict[str, Any]:
    text = _clean_text(html_body)
    parser = _PagasaTableParser()
    parser.feed(html_body)
    station_row = next((row for row in parser.rows if len(row) >= 8 and row[0].strip() == AWS_SITE_ID and "science garden" in row[1].lower()), None)
    if station_row:
            cells = station_row
            station_name = cells[1] or AWS_SITE_NAME
            return {
                "station": station_name,
                "site_id": cells[0] or AWS_SITE_ID,
                "temperature_c": _number_from_cell(cells[2]),
                "humidity_percent": _number_from_cell(cells[3]),
                "wind_speed": _number_from_cell(cells[4]),
                "wind_direction": cells[5].upper() if cells[5] not in {"", "--"} else None,
                "precipitation_mm_hr": _number_from_cell(cells[6]),
                "pressure_hpa": _number_from_cell(cells[7]),
                "observed_at": cells[9] if len(cells) > 9 and cells[9] not in {"", "--"} else _timestamp(),
                "source": "PAGASA AWS",
            }
    station_match = re.search(r"science\s+garden.{0,1800}", text, re.IGNORECASE)
    station_text = station_match.group(0) if station_match else text
    site_id_match = re.search(r"(?:site\s*id|station\s*id)\s*[:#-]?\s*(\d+)", station_text, re.IGNORECASE)
    site_id = site_id_match.group(1) if site_id_match else AWS_SITE_ID
    if site_id != AWS_SITE_ID and station_match:
        site_id = AWS_SITE_ID

    temperature = _number_after(station_text, ("temperature", "temp"))
    humidity = _number_after(station_text, ("relative humidity", "humidity", "rh"))
    wind_speed = _number_after(station_text, ("wind speed", "windspeed"))
    wind_direction_match = re.search(r"(?:wind direction|wind dir(?:ection)?)\s*[:=\-]?\s*([A-Za-z]+|\d+(?:\.\d+)?)", station_text, re.IGNORECASE)
    precipitation = _number_after(station_text, ("precipitation", "rainfall", "rain"))
    pressure = _number_after(station_text, ("pressure", "barometric pressure", "barometer"))

    if temperature is None and humidity is None and precipitation is None:
        raise ValueError("Science Garden station readings were not found in PAGASA response")

    return {
        "station": AWS_SITE_NAME,
        "site_id": site_id,
        "temperature_c": temperature,
        "humidity_percent": humidity,
        "wind_speed": wind_speed,
        "wind_direction": wind_direction_match.group(1).upper() if wind_direction_match else None,
        "precipitation_mm_hr": precipitation,
        "pressure_hpa": pressure,
        "observed_at": _timestamp_after(station_text) or _timestamp(),
        "source": "PAGASA AWS",
    }


async def _fetch_pagasa(client: httpx.AsyncClient) -> dict[str, Any]:
    response = await client.get(AWS_URL)
    response.raise_for_status()
    return _parse_pagasa(response.text)


async def _fetch_open_meteo(client: httpx.AsyncClient) -> dict[str, Any]:
    response = await client.get(OPEN_METEO_URL, params=OPEN_METEO_PARAMS)
    response.raise_for_status()
    try:
        payload = response.json()
    except ValueError as error:
        raise ValueError("Open-Meteo returned a non-JSON response") from error
    if payload.get("error"):
        reason = payload.get("reason") or "provider rejected the request"
        raise ValueError(f"Open-Meteo error: {reason}")
    if not payload.get("hourly") or not payload.get("daily"):
        raise ValueError("Open-Meteo response did not include hourly and daily forecast data")
    return {
        "latitude": payload.get("latitude"),
        "longitude": payload.get("longitude"),
        "timezone": payload.get("timezone", "Asia/Manila"),
        "hourly": payload["hourly"],
        "daily": payload["daily"],
        "source": "Open-Meteo",
    }


async def _load_source(source: str, fetcher: Any, client: httpx.AsyncClient) -> tuple[Any, bool, str | None]:
    async with _source_locks[source]:
        # Re-check after acquiring the lock so concurrent requests share one
        # provider call instead of multiplying traffic during a cold start or
        # cache refresh.
        if _cache_is_fresh(source):
            return _cached(source), False, None

        last_error: Exception | None = None
        for attempt in range(2):
            try:
                payload = await fetcher(client)
                await _save_cache(source, payload)
                return payload, False, None
            except (httpx.HTTPError, asyncio.TimeoutError, OSError, ValueError, KeyError, TypeError) as error:
                last_error = error
                # Retrying a rate-limited request only increases the provider's
                # quota pressure. HTTP 429 is returned immediately and the
                # cached payload below remains the source of truth when one
                # exists.
                if isinstance(error, httpx.HTTPStatusError) and error.response.status_code == 429:
                    break
                if attempt == 0:
                    await asyncio.sleep(0.35)

        if isinstance(last_error, httpx.HTTPStatusError):
            error_message = f"HTTP {last_error.response.status_code} from provider"
        else:
            error_message = str(last_error) or "source request failed"
        logger.warning("Weather source %s failed after retry: %s", source, error_message)
        fallback = _cached(source)
        if fallback is not None:
            return fallback, True, error_message
        return None, True, error_message


def _rainfall_risk(precipitation_mm_hr: float | None) -> dict[str, str]:
    amount = precipitation_mm_hr or 0
    if amount <= 0:
        label, level = "Normal", "normal"
    elif amount < 2.5:
        label, level = "Light", "light"
    elif amount < 7.5:
        label, level = "Moderate", "moderate"
    else:
        label, level = "Heavy-Intense", "heavy"
    return {"label": label, "level": level}


def _next_hour_indexes(hourly: dict[str, Any], count: int = 6) -> list[int]:
    times = hourly.get("time") or []
    now = datetime.now(FORECAST_TIMEZONE).replace(tzinfo=None)
    indexes: list[int] = []
    for index, value in enumerate(times):
        try:
            forecast_time = datetime.fromisoformat(str(value))
            if forecast_time.tzinfo:
                forecast_time = forecast_time.astimezone(FORECAST_TIMEZONE).replace(tzinfo=None)
            if forecast_time > now:
                indexes.append(index)
        except (TypeError, ValueError):
            continue
        if len(indexes) == count:
            break
    return indexes


def _forecast_advisory(forecast: dict[str, Any] | None) -> dict[str, Any]:
    if not forecast:
        return {"label": "Unavailable", "level": "unknown", "hours": 6, "max_probability": None, "rain_sum_mm": None}
    hourly = forecast.get("hourly", {})
    probability_values = hourly.get("precipitation_probability") or []
    precipitation_values = hourly.get("precipitation") or []
    indexes = [index for index in _next_hour_indexes(hourly) if index < len(probability_values) and index < len(precipitation_values)]
    probabilities = [probability_values[index] for index in indexes]
    precipitation = [precipitation_values[index] for index in indexes]
    max_probability = max((value for value in probabilities if isinstance(value, (int, float))), default=0)
    rain_sum = sum(value for value in precipitation if isinstance(value, (int, float)))
    if max_probability >= 70 or rain_sum >= 5:
        label, level = "Rain likely", "high"
    elif max_probability >= 40 or rain_sum >= 1:
        label, level = "Rain possible", "moderate"
    else:
        label, level = "Low rain chance", "normal"
    return {"label": label, "level": level, "hours": 6, "max_probability": max_probability, "rain_sum_mm": round(rain_sum, 1)}


@router.get("/summary")
async def get_weather_summary() -> dict[str, Any]:
    timeout = httpx.Timeout(20.0, connect=10.0)
    headers = {
        "Accept": "application/json, text/html;q=0.9, */*;q=0.8",
        "User-Agent": "RESQ-Route/1.0 weather proxy",
    }
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True, headers=headers) as client:
        aws_result, forecast_result = await asyncio.gather(
            _load_source("pagasa_aws", _fetch_pagasa, client),
            _load_source("open_meteo", _fetch_open_meteo, client),
        )

    aws, aws_stale, aws_error = aws_result
    forecast, forecast_stale, forecast_error = forecast_result
    current_risk = _rainfall_risk(aws.get("precipitation_mm_hr") if aws else None)
    return {
        "scope": SCOPE,
        "generated_at": _timestamp(),
        "stale": aws_stale or forecast_stale,
        "is_fallback": aws_stale or forecast_stale,
        "aws": aws,
        "forecast": forecast,
        "advisories": {
            "current": {**current_risk, "source": "PAGASA AWS"},
            "upcoming": {**_forecast_advisory(forecast), "source": "Open-Meteo", "window_hours": 6},
        },
        "errors": {"pagasa": aws_error, "open_meteo": forecast_error},
        "source_status": {
            "pagasa": "fallback" if aws_stale else "live" if aws else "unavailable",
            "open_meteo": "fallback" if forecast_stale and forecast else "live" if forecast else "unavailable",
        },
    }
