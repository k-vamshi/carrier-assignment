import math
from datetime import datetime

from pydantic import BaseModel, Field, field_validator


class ErrorResponse(BaseModel):
    error: str
    code: str


class ReadingIn(BaseModel):
    metric_type: str = Field(min_length=1, max_length=64)
    value: float
    unit: str = Field(min_length=1, max_length=32)
    timestamp: datetime

    @field_validator("value")
    @classmethod
    def value_must_be_finite(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("value must be a finite float")
        return value

    @field_validator("timestamp")
    @classmethod
    def timestamp_must_be_utc(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("timestamp must include UTC timezone")
        if value.utcoffset().total_seconds() != 0:
            raise ValueError("timestamp must be in UTC")
        return value


class IngestRequest(BaseModel):
    readings: list[ReadingIn]


class IngestResponse(BaseModel):
    status: str
    device_id: str
    received: int


class MetricReadingOut(BaseModel):
    metric_type: str
    value: float
    unit: str
    timestamp: datetime


class MetricsPageResponse(BaseModel):
    device_id: str
    readings: list[MetricReadingOut]
    next_cursor: str | None


class AggregateStats(BaseModel):
    min: float | None
    max: float | None
    mean: float | None
    p95: float | None
    count: int | None


class AggregateWindow(BaseModel):
    from_ts: datetime = Field(alias="from")
    to_ts: datetime = Field(alias="to")


class AggregatesResponse(BaseModel):
    device_id: str
    window: AggregateWindow
    aggregates: dict[str, AggregateStats]


class DeviceSummary(BaseModel):
    device_id: str
    type: str
    last_seen: datetime | None
    reading_count: int


class DevicesResponse(BaseModel):
    devices: list[DeviceSummary]


class DeleteMetricsResponse(BaseModel):
    device_id: str
    deleted: int


class HealthResponse(BaseModel):
    status: str
    env: str
    storage: str
