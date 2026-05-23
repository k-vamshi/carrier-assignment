from datetime import UTC
from typing import Annotated

from fastapi import Path, status
from sqlalchemy import text

from app.core.errors import bad_request_error
from app.schemas.telemetry import IngestRequest, IngestResponse

from .shared import DBSession, ensure_device_exists, fetch_device_metric_mapping, router


@router.post(
    "/devices/{device_id}/metrics",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=IngestResponse,
)
async def ingest_metrics(
    payload: IngestRequest,
    device_id: Annotated[str, Path(min_length=1)],
    db: DBSession,
) -> IngestResponse:
    await ensure_device_exists(db, device_id)
    metric_map = await fetch_device_metric_mapping(db, device_id)

    rows_to_insert: list[dict[str, object]] = []
    for reading in payload.readings:
        device_metric_map_id = metric_map.get(reading.metric_type)
        if device_metric_map_id is None:
            raise bad_request_error(
                f"Metric '{reading.metric_type}' is not valid for device {device_id}",
                code="INVALID_METRIC_TYPE",
            )
        rows_to_insert.append(
            {
                "device_metric_map_id": device_metric_map_id,
                "unit": reading.unit,
                "value": reading.value,
                "timestamp": reading.timestamp.astimezone(UTC),
            }
        )

    if rows_to_insert:
        await db.execute(
            text(
                """
                INSERT INTO telemetry_readings (
                    device_metric_map_id,
                    unit,
                    value,
                    timestamp
                )
                VALUES (
                    :device_metric_map_id,
                    :unit,
                    :value,
                    :timestamp
                )
                """
            ),
            rows_to_insert,
        )
        await db.commit()

    return IngestResponse(
        status="accepted",
        device_id=device_id,
        received=len(payload.readings),
    )
