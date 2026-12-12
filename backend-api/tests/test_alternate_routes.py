import os

for key, value in {
    "DATABASE_URL": "postgresql+asyncpg://test:test@localhost/test",
    "SUPABASE_URL": "https://example.supabase.co",
    "SUPABASE_KEY": "test-key",
    "SECRET_KEY": "test-secret",
    "BREVO_API_KEY": "test-key",
    "BREVO_API_URL": "https://example.invalid",
    "EMAILS_FROM_EMAIL": "test@example.invalid",
}.items():
    os.environ.setdefault(key, value)

import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy.exc import ProgrammingError

from app.api.v1.alternate_routes import (
    AlternateRouteSubmission,
    _raise_for_missing_alternate_routes_table,
    _route_length_meters,
)


def submission_payload() -> dict:
    return {
        "base_route_id": "safe-reroute",
        "tier": 1,
        "label": "East-side path",
        "reason": "The west footbridge is flooded",
        "origin": {"latitude": 14.65, "longitude": 120.98},
        "destination": {"latitude": 14.651, "longitude": 120.981},
        "waypoints": [{"latitude": 14.6505, "longitude": 120.9805}],
        "geometry": {
            "type": "LineString",
            "coordinates": [[120.98, 14.65], [120.9805, 14.6505], [120.981, 14.651]],
        },
        "distance_meters": 150,
        "duration_seconds": 120,
        "noah_overlap": False,
        "noah_overlap_ids": [],
        "source": "user_submitted",
        "status": "pending_review",
    }


@pytest.mark.parametrize("tier", [1, 2, 3])
def test_submission_keeps_system_tier_and_user_source(tier: int) -> None:
    payload = submission_payload()
    payload["tier"] = tier

    route = AlternateRouteSubmission.model_validate(payload)

    assert route.tier == tier
    assert route.source == "user_submitted"
    assert route.status == "pending_review"


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("tier", 4),
        ("source", "automated"),
        ("status", "approved"),
        ("geometry", {"type": "Polygon", "coordinates": []}),
        ("label", "   "),
    ],
)
def test_submission_rejects_invalid_tier_or_path_metadata(field: str, value: object) -> None:
    payload = submission_payload()
    payload[field] = value

    with pytest.raises(ValidationError):
        AlternateRouteSubmission.model_validate(payload)


def test_route_length_uses_wgs84_coordinates() -> None:
    distance = _route_length_meters([[120.98, 14.65], [120.98, 14.651]])

    assert 110 < distance < 112


def test_missing_alternate_route_table_returns_setup_error() -> None:
    error = ProgrammingError("SELECT ...", {}, Exception("undefined table"))
    error.orig.sqlstate = "42P01"

    with pytest.raises(HTTPException) as raised:
        _raise_for_missing_alternate_routes_table(error)

    assert raised.value.status_code == 503
    assert "031_create_user_submitted_alternate_routes.sql" in raised.value.detail
