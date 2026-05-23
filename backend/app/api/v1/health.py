import asyncio

from fastapi import APIRouter
from sqlalchemy import text

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.schemas.telemetry import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def healthcheck() -> HealthResponse:
    settings = get_settings()
    storage = "ok"
    try:
        async with SessionLocal() as db:
            await asyncio.wait_for(db.execute(text("SELECT 1")), timeout=1.5)
    except Exception:  # noqa: BLE001
        storage = "down"

    status = "ok" if storage == "ok" else "degraded"
    return HealthResponse(status=status, env=settings.app_env, storage=storage)
