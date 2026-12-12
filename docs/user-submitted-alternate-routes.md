# User-submitted alternate routes

Alternate paths are user-authored overlays, not a fourth automated routing tier.
System-generated routing remains tier 1 (safe), tier 2 (hazardous), and tier 3
(AI-assisted fallback). Every persisted alternate has
`source: "user_submitted"` and retains the base route's tier as context.

## Database setup

Apply `database/migrations/031_create_user_submitted_alternate_routes.sql` to the
Supabase/PostGIS database before deploying the API. The migration stores route
lines as `geometry(LineString, 4326)`, endpoints as geography points, and
waypoints/NOAH grid identifiers as JSONB. GIST and partial status indexes support
vicinity and dispatcher queue lookups. The app talks to this table through the
authenticated FastAPI service; it is not intended for direct anonymous client
access.

## API contract

All paths below are under `/api/v1/routes`. Submission requires the normal
`Authorization: Bearer <access-token>` header.

```http
POST /api/v1/routes/alternates
Content-Type: application/json
```

```json
{
  "base_route_id": "safe-reroute",
  "tier": 1,
  "label": "Use the covered east-side road",
  "reason": "The west footbridge is flooded",
  "notes": "Observed water over the western approach at 14:10.",
  "origin": { "latitude": 14.6501, "longitude": 120.9812 },
  "destination": { "latitude": 14.6542, "longitude": 120.9901 },
  "waypoints": [{ "latitude": 14.6521, "longitude": 120.9854 }],
  "geometry": {
    "type": "LineString",
    "coordinates": [[120.9812, 14.6501], [120.9854, 14.6521], [120.9901, 14.6542]]
  },
  "distance_meters": 1120,
  "duration_seconds": 870,
  "noah_overlap": false,
  "noah_overlap_ids": [],
  "source": "user_submitted",
  "status": "pending_review"
}
```

The API validates WGS84 GeoJSON, recalculates line distance, and ORs the client's
UP NOAH overlay result with intersections against published flood polygons in
`hazard_map_layers`. A client-provided warning is retained because the full local
100-year NOAH GeoJSON may be more complete than the published subset. These
overlap fields are advisories and do not certify a path as safe.
When the local layer is available, the citizen route panel names every
intersected hazard category (low, medium, and/or high); if category metadata is
missing, it reports that rather than guessing.

Dispatchers and admins can list pending submissions with
`GET /api/v1/routes/alternates/pending`, then review with:

```http
PATCH /api/v1/routes/alternates/{id}/review
Content-Type: application/json

{ "status": "approved", "remarks": "Confirmed passable by field team." }
```

Set `status` to `rejected` to decline. Non-dispatcher/admin roles receive 403;
already reviewed records return 409.

Approved suggestions are queried with
`GET /api/v1/routes/alternates/vicinity?origin_latitude=14.65&origin_longitude=120.98&current_latitude=14.651&current_longitude=120.985`.
The response includes approved routes whose origin is within `radius_meters`
(default 750 m) of the requested origin, or whose line is within 250 m of the
current position. `ST_DWithin` runs against indexed geography/geometry columns.
If the migration has not been applied, the API returns `503` with the required
migration path instead of a generic server error.
If only origin matching is needed, omit both `current_latitude` and
`current_longitude`.

Equivalent SQL for the matching rule:

```sql
SELECT id, label, tier, route_geometry, noah_overlap, noah_overlap_ids
FROM public.user_submitted_alternate_routes
WHERE status = 'approved'
  AND (
    ST_DWithin(origin, ST_SetSRID(ST_MakePoint(:origin_lon, :origin_lat), 4326)::geography, :radius_meters)
    OR (
      :has_current_position
      AND ST_DWithin(route_geometry::geography, ST_SetSRID(ST_MakePoint(:current_lon, :current_lat), 4326)::geography, 250)
    )
  )
ORDER BY created_at DESC
LIMIT 25;
```

Bind `has_current_position` to `true` when both current coordinates are supplied,
otherwise `false`.

## Web integration

1. Apply migration 031, then deploy the backend with the alternate-routes router.
2. Keep normal route calculation on `/api/v1/routing/walk`; do not add an
   automated tier for user paths.
3. In the citizen evacuation map, start editing from the selected route. Drag
   the visible control waypoint or tap the map to add waypoints; each edit
   recalculates every connected leg through the existing routing endpoint.
   Undo and Reset discard draft edits. Touch drags use native MapLibre markers.
4. Submit the draft with the authenticated POST payload above. It enters
   `pending_review` and stays separate from automated route choices.
5. Dispatchers review submissions in the operations console. On approval, fetch
   vicinity suggestions as the citizen routes or their location changes and
   show each as an optional, explicitly user-sourced route with its stored
   flood-overlap warning.
