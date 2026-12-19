from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .api.v1 import alternate_routes, auth, shelters, inventory, hazards, road_hazards, routing, center_coordinator, coordinator_dashboard, admin_dashboard, audit_logs, predictions, operations, rescuers, rbac, voice_command
from .api import weather
from .api.websockets import telemetry
from .core.config import settings
from .db.base import init_db
from .models import center, evacuee, vehicle, report, user, rescuer, emergency_alert, emergency_alert_status_report, road_hazard, household, hazard_map_layer, system_audit_log

api = FastAPI(title="RESQ-Route API", version="1.0.0")

origins = [
    "http://localhost:3000",  # React frontend
    "http://localhost:8000",   # FastAPI backend
    "https://resq-route-frontend.onrender.com",  # Production frontend
    "https://resq-route-test.onrender.com",  # Develop deployed frontend
]

configured_origins = getattr(settings, "CORS_ORIGINS", [])
if isinstance(configured_origins, str):
    configured_origins = [origin.strip() for origin in configured_origins.split(",") if origin.strip()]
origins.extend(origin for origin in configured_origins if origin != "*")

# Include routers
api.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
api.include_router(shelters.router, prefix="/api/v1/shelters", tags=["shelters"])
api.include_router(inventory.router, prefix="/api/v1/inventory", tags=["inventory"])
api.include_router(coordinator_dashboard.router, prefix="/api/v1/coordinator-dashboard", tags=["coordinator-dashboard"])
api.include_router(admin_dashboard.router, prefix="/api/v1/admin-dashboard", tags=["admin-dashboard"])
api.include_router(operations.router, prefix="/api/v1/operations", tags=["operations"])
api.include_router(rescuers.router, prefix="/api/v1/rescuers", tags=["rescuers"])
api.include_router(audit_logs.router, prefix="/api/v1/audit-logs", tags=["audit-logs"])
api.include_router(rbac.router, prefix="/api/v1/rbac", tags=["rbac"])
api.include_router(center_coordinator.router, prefix="/api/v1/center-coordinator", tags=["center-coordinator"])
api.include_router(hazards.router, prefix="/api/v1/hazards", tags=["hazards"])
api.include_router(predictions.router, prefix="/api/v1/predictions", tags=["predictions"])
api.include_router(road_hazards.router, prefix="/api/v1/road-hazards", tags=["road-hazards"])
api.include_router(routing.router, prefix="/api/v1/routing", tags=["routing"])
api.include_router(alternate_routes.router, prefix="/api/v1/routes", tags=["alternate-routes"])
api.include_router(voice_command.router, prefix="/api/v1", tags=["voice-command"])
api.include_router(telemetry.router, tags=["websockets"])
api.include_router(weather.router, prefix="/api/weather", tags=["weather"])
# app.include_router(auth.router, prefix="/api/v1/auth", tags=["rescuers"])

@api.on_event("startup")
async def startup_event():
    await init_db()

@api.get("/")
async def root():
    return {"message": "RESQ-Route API", "version": "1.0.0"}

@api.get("/health")
async def health_check():
    return {"status": "healthy"}

# Wrap the complete ASGI app so CORS headers are also applied to unhandled errors.
app = CORSMiddleware(
    app=api,
    allow_origins=origins,
    allow_origin_regex=r"https://([a-z0-9-]+\.)?onrender\.com|https://([a-z0-9-]+\.)?ngrok-free\.(dev|app)|https://([a-z0-9-]+\.)?loca\.lt",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
