from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Path, Query
from sqlalchemy import text

from app.core.errors import bad_request_error
from app.schemas.telemetry import AggregatesResponse, AggregateWindow

from .shared import DBSession, ensure_device_exists, gather_metric_aggregates, router


@router.get("/devices/{device_id}/aggregates", response_model=AggregatesResponse)
async def get_aggregates(
    device_id: Annotated[str, Path(min_length=1)],
    db: DBSession,
    from_ts: Annotated[datetime | None, Query(alias="from")] = None,
    to_ts: Annotated[datetime | None, Query(alias="to")] = None,
) -> AggregatesResponse:
    await ensure_device_exists(db, device_id)

    to_value = (to_ts or datetime.now(tz=UTC)).astimezone(UTC)
    from_value = (from_ts or (to_value - timedelta(days=1))).astimezone(UTC)
    if from_value > to_value:
        raise bad_request_error("'from' must be <= 'to'", code="INVALID_TIME_WINDOW")

    metric_result = await db.execute(
        text(
            """
            SELECT mt.metric_type
            FROM device_metric_map dmm
            JOIN devices d ON d.id = dmm.device_id
            JOIN metric_types mt ON mt.id = dmm.metric_type_id
            WHERE d.device_id = :device_id
            ORDER BY mt.metric_type
            """
        ),
        {"device_id": device_id},
    )
    metric_types = [str(row.metric_type) for row in metric_result]

    stats = await gather_metric_aggregates(
        device_id=device_id,
        metric_types=metric_types,
        from_ts=from_value,
        to_ts=to_value,
    )

    return AggregatesResponse(
        device_id=device_id,
        window=AggregateWindow(**{"from": from_value, "to": to_value}),
        aggregates={metric: stat for metric, stat in zip(metric_types, stats, strict=False)},
    )
