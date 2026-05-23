from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import Path, Query
from sqlalchemy import text

from app.schemas.telemetry import MetricReadingOut, MetricsPageResponse

from .shared import DBSession, decode_cursor, encode_cursor, ensure_device_exists, router

# Maps bucket param value → interval in seconds, used for epoch-floor bucketing.
_BUCKET_SECONDS: dict[str, int] = {
    "5m": 300,
    "15m": 900,
    "1h": 3600,
    "6h": 21600,
    "1d": 86400,
}

BucketParam = Annotated[
    Literal["5m", "15m", "1h", "6h", "1d"] | None,
    Query(description="Time-bucket interval for downsampled averages. Incompatible with cursor."),
]


@router.get("/devices/{device_id}/metrics", response_model=MetricsPageResponse)
async def get_metrics(
    device_id: Annotated[str, Path(min_length=1)],
    db: DBSession,
    metric_type: Annotated[str | None, Query()] = None,
    from_ts: Annotated[datetime | None, Query(alias="from")] = None,
    to_ts: Annotated[datetime | None, Query(alias="to")] = None,
    limit: Annotated[int, Query(ge=1, le=1000)] = 100,
    cursor: Annotated[str | None, Query()] = None,
    bucket: BucketParam = None,
) -> MetricsPageResponse:
    await ensure_device_exists(db, device_id)

    # ── Bucketed (downsampled) path ──────────────────────────────────────────
    # When `bucket` is supplied, return AVG-per-bucket for the full window.
    # Cursor pagination is not applicable here (result is always small).
    if bucket is not None:
        bucket_secs = _BUCKET_SECONDS[bucket]

        where_parts = ["d.device_id = :device_id"]
        params: dict[str, object] = {"device_id": device_id, "bucket_secs": bucket_secs}

        if metric_type:
            where_parts.append("mt.metric_type = :metric_type")
            params["metric_type"] = metric_type
        if from_ts:
            where_parts.append("tr.timestamp >= :from_ts")
            params["from_ts"] = from_ts.astimezone(UTC)
        if to_ts:
            where_parts.append("tr.timestamp <= :to_ts")
            params["to_ts"] = to_ts.astimezone(UTC)

        where_sql = " AND ".join(where_parts)
        result = await db.execute(
            text(
                f"""
                SELECT
                    mt.metric_type,
                    MIN(tr.unit) AS unit,
                    AVG(tr.value) AS value,
                    to_timestamp(
                        floor(extract(epoch from tr.timestamp) / :bucket_secs) * :bucket_secs
                    ) AT TIME ZONE 'UTC' AS bucket_ts
                FROM telemetry_readings tr
                JOIN device_metric_map dmm ON dmm.id = tr.device_metric_map_id
                JOIN devices d ON d.id = dmm.device_id
                JOIN metric_types mt ON mt.id = dmm.metric_type_id
                WHERE {where_sql}
                GROUP BY mt.metric_type, floor(extract(epoch from tr.timestamp) / :bucket_secs)
                ORDER BY bucket_ts ASC
                """
            ),
            params,
        )
        readings = [
            MetricReadingOut(
                metric_type=str(row.metric_type),
                value=float(row.value),
                unit=str(row.unit),
                timestamp=row.bucket_ts,
            )
            for row in result
        ]
        return MetricsPageResponse(device_id=device_id, readings=readings, next_cursor=None)

    # ── Raw cursor-paginated path ────────────────────────────────────────────
    where_parts = ["d.device_id = :device_id"]
    params = {"device_id": device_id, "limit": limit + 1}

    if metric_type:
        where_parts.append("mt.metric_type = :metric_type")
        params["metric_type"] = metric_type
    if from_ts:
        where_parts.append("tr.timestamp >= :from_ts")
        params["from_ts"] = from_ts.astimezone(UTC)
    if to_ts:
        where_parts.append("tr.timestamp <= :to_ts")
        params["to_ts"] = to_ts.astimezone(UTC)
    if cursor:
        cursor_ts, cursor_id = decode_cursor(cursor)
        where_parts.append("(tr.timestamp, tr.id) < (:cursor_ts, :cursor_id)")
        params["cursor_ts"] = cursor_ts
        params["cursor_id"] = cursor_id

    where_sql = " AND ".join(where_parts)
    result = await db.execute(
        text(
            f"""
            SELECT tr.id, mt.metric_type, tr.value, tr.unit, tr.timestamp
            FROM telemetry_readings tr
            JOIN device_metric_map dmm ON dmm.id = tr.device_metric_map_id
            JOIN devices d ON d.id = dmm.device_id
            JOIN metric_types mt ON mt.id = dmm.metric_type_id
            WHERE {where_sql}
            ORDER BY tr.timestamp DESC, tr.id DESC
            LIMIT :limit
            """
        ),
        params,
    )
    rows = list(result)

    has_next_page = len(rows) > limit
    page_rows = rows[:limit]

    next_cursor = None
    if has_next_page and page_rows:
        last = page_rows[-1]
        next_cursor = encode_cursor(last.timestamp, int(last.id))

    readings = [
        MetricReadingOut(
            metric_type=str(row.metric_type),
            value=float(row.value),
            unit=str(row.unit),
            timestamp=row.timestamp,
        )
        for row in page_rows
    ]
    return MetricsPageResponse(device_id=device_id, readings=readings, next_cursor=next_cursor)
