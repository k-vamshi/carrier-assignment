from datetime import UTC, datetime
from typing import Annotated

from fastapi import Path, Query
from sqlalchemy import text

from app.schemas.telemetry import DeleteMetricsResponse

from .shared import DBSession, ensure_device_exists, router


@router.delete("/devices/{device_id}/metrics", response_model=DeleteMetricsResponse)
async def purge_old_metrics(
    device_id: Annotated[str, Path(min_length=1)],
    before: Annotated[datetime, Query()],
    db: DBSession,
) -> DeleteMetricsResponse:
    await ensure_device_exists(db, device_id)
    before_utc = before.astimezone(UTC)

    result = await db.execute(
        text(
            """
            DELETE FROM telemetry_readings tr
            USING device_metric_map dmm, devices d
            WHERE tr.device_metric_map_id = dmm.id
              AND dmm.device_id = d.id
              AND d.device_id = :device_id
              AND tr.timestamp < :before
            RETURNING tr.id
            """
        ),
        {"device_id": device_id, "before": before_utc},
    )
    deleted_rows = result.fetchall()
    await db.commit()
    return DeleteMetricsResponse(device_id=device_id, deleted=len(deleted_rows))
