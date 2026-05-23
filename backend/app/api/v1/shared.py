import asyncio
import base64
import math
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import require_api_key
from app.core.errors import bad_request_error, not_found_error
from app.db.session import SessionLocal, get_db
from app.schemas.telemetry import AggregateStats

router = APIRouter(tags=["telemetry"], dependencies=[Depends(require_api_key)])
DBSession = Annotated[AsyncSession, Depends(get_db)]


def encode_cursor(timestamp: datetime, reading_id: int) -> str:
    payload = f"{timestamp.isoformat()}|{reading_id}".encode()
    return base64.urlsafe_b64encode(payload).decode("utf-8")


def decode_cursor(cursor: str) -> tuple[datetime, int]:
    try:
        payload = base64.urlsafe_b64decode(cursor.encode("utf-8")).decode("utf-8")
        timestamp_text, reading_id_text = payload.split("|", 1)
        parsed = datetime.fromisoformat(timestamp_text)
        return parsed, int(reading_id_text)
    except Exception as exc:  # noqa: BLE001
        raise bad_request_error("Invalid cursor", code="INVALID_CURSOR") from exc


def percentile(values: list[float], p: float) -> float | None:
    if not values:
        return None
    sorted_values = sorted(values)
    index = (len(sorted_values) - 1) * p
    lower = math.floor(index)
    upper = math.ceil(index)
    if lower == upper:
        return float(sorted_values[lower])
    lower_value = sorted_values[lower]
    upper_value = sorted_values[upper]
    return float(lower_value + (upper_value - lower_value) * (index - lower))


async def ensure_device_exists(db: AsyncSession, device_id: str) -> None:
    result = await db.execute(
        text("SELECT 1 FROM devices WHERE device_id = :device_id"),
        {"device_id": device_id},
    )
    if result.scalar_one_or_none() is None:
        raise not_found_error("Device")


async def fetch_device_metric_mapping(db: AsyncSession, device_id: str) -> dict[str, int]:
    result = await db.execute(
        text(
            """
            SELECT mt.metric_type, dmm.id AS device_metric_map_id
            FROM device_metric_map dmm
            JOIN devices d ON d.id = dmm.device_id
            JOIN metric_types mt ON mt.id = dmm.metric_type_id
            WHERE d.device_id = :device_id
            """
        ),
        {"device_id": device_id},
    )
    return {str(row.metric_type): int(row.device_metric_map_id) for row in result}


async def aggregate_for_metric(
    *,
    device_id: str,
    metric_type: str,
    from_ts: datetime,
    to_ts: datetime,
) -> AggregateStats:
    async with SessionLocal() as db:
        result = await db.execute(
            text(
                """
                SELECT tr.value
                FROM telemetry_readings tr
                JOIN device_metric_map dmm ON dmm.id = tr.device_metric_map_id
                JOIN devices d ON d.id = dmm.device_id
                JOIN metric_types mt ON mt.id = dmm.metric_type_id
                WHERE d.device_id = :device_id
                  AND mt.metric_type = :metric_type
                  AND tr.timestamp >= :from_ts
                  AND tr.timestamp <= :to_ts
                """
            ),
            {
                "device_id": device_id,
                "metric_type": metric_type,
                "from_ts": from_ts,
                "to_ts": to_ts,
            },
        )
        values = [float(row.value) for row in result]

    if not values:
        return AggregateStats(min=None, max=None, mean=None, p95=None, count=None)

    return AggregateStats(
        min=min(values),
        max=max(values),
        mean=sum(values) / len(values),
        p95=percentile(values, 0.95),
        count=len(values),
    )


async def gather_metric_aggregates(
    *,
    device_id: str,
    metric_types: list[str],
    from_ts: datetime,
    to_ts: datetime,
) -> list[AggregateStats]:
    tasks = [
        aggregate_for_metric(
            device_id=device_id,
            metric_type=metric,
            from_ts=from_ts,
            to_ts=to_ts,
        )
        for metric in metric_types
    ]
    return await asyncio.gather(*tasks)
