from sqlalchemy import text

from app.schemas.telemetry import DevicesResponse, DeviceSummary

from .shared import DBSession, router


@router.get("/devices", response_model=DevicesResponse)
async def list_devices(db: DBSession) -> DevicesResponse:
    result = await db.execute(
        text(
            """
            SELECT
                d.device_id,
                d.device_type,
                MAX(tr.timestamp) AS last_seen,
                COUNT(tr.id) AS reading_count
            FROM devices d
            LEFT JOIN device_metric_map dmm ON dmm.device_id = d.id
            LEFT JOIN telemetry_readings tr ON tr.device_metric_map_id = dmm.id
            GROUP BY d.id, d.device_id, d.device_type
            ORDER BY d.device_id
            """
        )
    )

    devices = [
        DeviceSummary(
            device_id=str(row.device_id),
            type=str(row.device_type),
            last_seen=row.last_seen,
            reading_count=int(row.reading_count or 0),
        )
        for row in result
    ]
    return DevicesResponse(devices=devices)
