import json
import math
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, text
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.ext.asyncio import AsyncSession
from shapely.geometry import LineString, shape
from sqlmodel import select

from app.core.security import get_current_user
from app.db.session import get_session
from app.models.hazard_map_layer import HazardMapLayer

router = APIRouter()


class RoutePoint(BaseModel):
    model_config = ConfigDict(extra="forbid")

    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class AlternateRouteSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    base_route_id: str = Field(min_length=1, max_length=120)
    tier: int = Field(ge=1, le=3)
    label: str = Field(min_length=2, max_length=120)
    reason: str = Field(min_length=2, max_length=500)
    notes: Optional[str] = Field(default=None, max_length=2000)
    origin: RoutePoint
    destination: RoutePoint
    waypoints: list[RoutePoint] = Field(default_factory=list, max_length=8)
    geometry: dict[str, Any]
    distance_meters: float = Field(gt=0, le=2_000_000)
    duration_seconds: float = Field(gt=0, le=172_800)
    noah_overlap: bool
    noah_overlap_ids: list[str] = Field(default_factory=list, max_length=1000)
    source: Literal["user_submitted"]
    status: Literal["pending_review"]

    @field_validator("geometry")
    @classmethod
    def validate_line_string(cls, geometry: dict[str, Any]) -> dict[str, Any]:
        if geometry.get("type") != "LineString":
            raise ValueError("geometry must be a GeoJSON LineString")
        coordinates = geometry.get("coordinates")
        if not isinstance(coordinates, list) or not 2 <= len(coordinates) <= 10000:
            raise ValueError("geometry.coordinates must contain 2 to 10000 points")
        for coordinate in coordinates:
            if (
                not isinstance(coordinate, (list, tuple))
                or len(coordinate) != 2
                or not all(isinstance(value, (int, float)) and math.isfinite(value) for value in coordinate)
                or not -180 <= coordinate[0] <= 180
                or not -90 <= coordinate[1] <= 90
            ):
                raise ValueError("LineString coordinates must be valid [longitude, latitude] pairs")
        return geometry

    @field_validator("label", "reason")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field must not be blank")
        return normalized


class AlternateRouteReview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["approved", "rejected"]
    remarks: Optional[str] = Field(default=None, max_length=1000)


def _require_dispatcher(credentials: dict[str, Any]) -> None:
    role = str(credentials.get("role", "")).lower().split(".")[-1]
    if role not in {"dispatcher", "admin"}:
        raise HTTPException(status_code=403, detail="Dispatcher account required")


def _route_length_meters(coordinates: list[list[float]]) -> float:
    radius = 6_371_008.8
    length = 0.0
    for (lon1, lat1), (lon2, lat2) in zip(coordinates, coordinates[1:]):
        lat_delta = math.radians(lat2 - lat1)
        lon_delta = math.radians(lon2 - lon1)
        haversine = min(1.0, (
            math.sin(lat_delta / 2) ** 2
            + math.cos(math.radians(lat1))
            * math.cos(math.radians(lat2))
            * math.sin(lon_delta / 2) ** 2
        ))
        length += radius * 2 * math.atan2(math.sqrt(haversine), math.sqrt(1 - haversine))
    return length


async def _published_noah_overlaps(
    session: AsyncSession,
    route: LineString,
) -> list[str]:
    result = await session.execute(
        select(HazardMapLayer).where(
            HazardMapLayer.is_published.is_(True),
            HazardMapLayer.hazard_type == "flood",
            func.lower(HazardMapLayer.source) == "up noah",
        )
    )
    return [
        layer.source_grid_id
        for layer in result.scalars()
        if shape(layer.geometry).intersects(route)
    ]


def _serialize_alternate(row: Any) -> dict[str, Any]:
    result = dict(row)
    geometry_json = result.pop("geometry_json", None)
    result["geometry"] = json.loads(geometry_json) if geometry_json else None
    return result


def _raise_for_missing_alternate_routes_table(error: ProgrammingError) -> None:
    original_error = error.orig
    sqlstate = getattr(original_error, "sqlstate", None) or getattr(original_error, "pgcode", None)
    if sqlstate == "42P01":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Alternate-route storage is not installed. Apply "
                "database/migrations/031_create_user_submitted_alternate_routes.sql."
            ),
        ) from error


@router.post("/alternates", status_code=status.HTTP_201_CREATED)
async def submit_alternate_route(
    payload: AlternateRouteSubmission,
    credentials: dict[str, Any] = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    submitted_by = credentials.get("sub")
    if not submitted_by:
        raise HTTPException(status_code=401, detail="Authenticated user identity is missing")

    coordinates = payload.geometry["coordinates"]
    route_line = LineString(coordinates)
    if not route_line.is_valid or route_line.is_empty:
        raise HTTPException(status_code=422, detail="Route geometry is invalid")
    geometry_distance = _route_length_meters(coordinates)
    if geometry_distance <= 0:
        raise HTTPException(status_code=422, detail="Route geometry must have a positive length")
    origin_distance = _route_length_meters([
        [payload.origin.longitude, payload.origin.latitude],
        coordinates[0],
    ])
    destination_distance = _route_length_meters([
        coordinates[-1],
        [payload.destination.longitude, payload.destination.latitude],
    ])
    if origin_distance > 150 or destination_distance > 150:
        raise HTTPException(
            status_code=422,
            detail="Route endpoints must be within 150 meters of the submitted origin and destination",
        )

    noah_ids = set(payload.noah_overlap_ids)
    noah_ids.update(await _published_noah_overlaps(session, route_line))
    geometry = {**payload.geometry, "coordinates": coordinates}
    statement = text(
        """
        INSERT INTO public.user_submitted_alternate_routes (
            base_route_id, tier, label, reason, notes,
            origin, destination, waypoints, route_geometry,
            distance_meters, duration_seconds, noah_overlap, noah_overlap_ids,
            source, status, submitted_by
        )
        VALUES (
            :base_route_id, :tier, :label, :reason, :notes,
            ST_SetSRID(ST_MakePoint(:origin_lon, :origin_lat), 4326)::geography,
            ST_SetSRID(ST_MakePoint(:destination_lon, :destination_lat), 4326)::geography,
            CAST(:waypoints AS jsonb),
            ST_SetSRID(ST_GeomFromGeoJSON(:geometry), 4326),
            :distance_meters, :duration_seconds, :noah_overlap,
            CAST(:noah_overlap_ids AS jsonb),
            'user_submitted', 'pending_review', :submitted_by
        )
        RETURNING id, base_route_id, tier, label, reason, notes,
            ST_Y(origin::geometry) AS origin_latitude,
            ST_X(origin::geometry) AS origin_longitude,
            ST_Y(destination::geometry) AS destination_latitude,
            ST_X(destination::geometry) AS destination_longitude,
            waypoints, ST_AsGeoJSON(route_geometry) AS geometry_json,
            distance_meters, duration_seconds, noah_overlap, noah_overlap_ids,
            source, status, submitted_by, created_at
        """
    )
    result = await session.execute(
        statement,
        {
            "base_route_id": payload.base_route_id,
            "tier": payload.tier,
            "label": payload.label.strip(),
            "reason": payload.reason.strip(),
            "notes": payload.notes.strip() if payload.notes else None,
            "origin_lon": payload.origin.longitude,
            "origin_lat": payload.origin.latitude,
            "destination_lon": payload.destination.longitude,
            "destination_lat": payload.destination.latitude,
            "waypoints": json.dumps([point.model_dump() for point in payload.waypoints]),
            "geometry": json.dumps(geometry),
            "distance_meters": geometry_distance,
            "duration_seconds": payload.duration_seconds,
            "noah_overlap": payload.noah_overlap or bool(noah_ids),
            "noah_overlap_ids": json.dumps(sorted(noah_ids)),
            "submitted_by": str(submitted_by),
        },
    )
    await session.commit()
    return _serialize_alternate(result.mappings().one())


@router.get("/alternates/pending")
async def pending_alternate_routes(
    credentials: dict[str, Any] = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    _require_dispatcher(credentials)
    result = await session.execute(
        text(
            """
            SELECT id, base_route_id, tier, label, reason, notes,
                ST_Y(origin::geometry) AS origin_latitude,
                ST_X(origin::geometry) AS origin_longitude,
                ST_Y(destination::geometry) AS destination_latitude,
                ST_X(destination::geometry) AS destination_longitude,
                waypoints, ST_AsGeoJSON(route_geometry) AS geometry_json,
                distance_meters, duration_seconds, noah_overlap, noah_overlap_ids,
                source, status, submitted_by, created_at
            FROM public.user_submitted_alternate_routes
            WHERE status = 'pending_review'
            ORDER BY created_at ASC
            LIMIT 100
            """
        )
    )
    return {"routes": [_serialize_alternate(row) for row in result.mappings()]}


@router.patch("/alternates/{alternate_id}/review")
async def review_alternate_route(
    alternate_id: int,
    payload: AlternateRouteReview,
    credentials: dict[str, Any] = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    _require_dispatcher(credentials)
    result = await session.execute(
        text(
            """
            UPDATE public.user_submitted_alternate_routes
            SET status = :review_status,
                reviewed_by = :reviewed_by,
                reviewed_at = NOW(),
                review_remarks = :remarks
            WHERE id = :alternate_id AND status = 'pending_review'
            RETURNING id, status, reviewed_by, reviewed_at, review_remarks
            """
        ),
        {
            "alternate_id": alternate_id,
            "review_status": payload.status,
            "reviewed_by": str(credentials.get("sub") or "dispatcher"),
            "remarks": payload.remarks.strip() if payload.remarks else None,
        },
    )
    reviewed = result.mappings().one_or_none()
    if reviewed is None:
        exists = await session.execute(
            text("SELECT 1 FROM public.user_submitted_alternate_routes WHERE id = :id"),
            {"id": alternate_id},
        )
        if exists.first() is None:
            raise HTTPException(status_code=404, detail="Alternate route not found")
        raise HTTPException(status_code=409, detail="This alternate route has already been reviewed")
    await session.commit()
    return dict(reviewed)


@router.get("/alternates/vicinity")
async def nearby_approved_alternates(
    origin_latitude: float = Query(ge=-90, le=90),
    origin_longitude: float = Query(ge=-180, le=180),
    current_latitude: Optional[float] = Query(default=None, ge=-90, le=90),
    current_longitude: Optional[float] = Query(default=None, ge=-180, le=180),
    radius_meters: int = Query(default=750, ge=50, le=5000),
    session: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    if (current_latitude is None) != (current_longitude is None):
        raise HTTPException(
            status_code=422,
            detail="current_latitude and current_longitude must be provided together",
        )

    try:
        result = await session.execute(
            text(
                """
                SELECT id, base_route_id, tier, label, reason, notes,
                    ST_Y(origin::geometry) AS origin_latitude,
                    ST_X(origin::geometry) AS origin_longitude,
                    ST_Y(destination::geometry) AS destination_latitude,
                    ST_X(destination::geometry) AS destination_longitude,
                    waypoints, ST_AsGeoJSON(route_geometry) AS geometry_json,
                    distance_meters, duration_seconds, noah_overlap, noah_overlap_ids,
                    source, status, submitted_by, created_at
                FROM public.user_submitted_alternate_routes
                WHERE status = 'approved'
                  AND (
                    ST_DWithin(
                        origin,
                        ST_SetSRID(ST_MakePoint(:origin_lon, :origin_lat), 4326)::geography,
                        :radius_meters
                    )
                    OR (
                        :has_current_position AND
                        ST_DWithin(
                            route_geometry::geography,
                            ST_SetSRID(ST_MakePoint(:current_lon, :current_lat), 4326)::geography,
                            250
                        )
                    )
                )
                ORDER BY created_at DESC
                LIMIT 25
            """
            ),
            {
                "origin_lon": origin_longitude,
                "origin_lat": origin_latitude,
                "current_lon": current_longitude,
                "current_lat": current_latitude,
                "has_current_position": current_latitude is not None,
                "radius_meters": radius_meters,
            },
        )
    except ProgrammingError as error:
        _raise_for_missing_alternate_routes_table(error)
        raise
    return {"routes": [_serialize_alternate(row) for row in result.mappings()]}
