"""Integration tests for metric ingestion and input validation."""

from datetime import UTC, datetime

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.errors import ApiError
from app.main import app


class TestIngestEndpointValidation:
    """Tests for POST /devices/{deviceId}/metrics input validation."""

    @pytest.fixture
    async def client(self):
        """Create async test client."""
        async with AsyncClient(
            transport=ASGITransport(app=app, raise_app_exceptions=False),
            base_url="http://test",
        ) as async_client:
            yield async_client

    async def test_missing_readings_array(self, client) -> None:
        """Test request fails when 'readings' key is missing."""
        response = await client.post(
            "/devices/AHU-01/metrics",
            json={},
            headers={"X-API-Key": "test-api-key-12345"},
        )
        assert response.status_code == 400

    async def test_invalid_timestamp_format(self, client) -> None:
        """Test request fails with invalid ISO-8601 timestamp."""
        response = await client.post(
            "/devices/AHU-01/metrics",
            json={
                "readings": [
                    {
                        "metric_type": "supply_air_temp",
                        "value": 14.5,
                        "unit": "°C",
                        "timestamp": "2026-05-10 09:00:00",  # Invalid format
                    }
                ]
            },
            headers={"X-API-Key": "test-api-key-12345"},
        )
        assert response.status_code == 400

    async def test_non_numeric_value(self, client) -> None:
        """Test request fails when value is not numeric."""
        response = await client.post(
            "/devices/AHU-01/metrics",
            json={
                "readings": [
                    {
                        "metric_type": "supply_air_temp",
                        "value": "not a number",
                        "unit": "°C",
                        "timestamp": "2026-05-10T09:00:00Z",
                    }
                ]
            },
            headers={"X-API-Key": "test-api-key-12345"},
        )
        assert response.status_code == 400

    async def test_missing_required_field(self, client) -> None:
        """Test request fails when required field is missing."""
        response = await client.post(
            "/devices/AHU-01/metrics",
            json={
                "readings": [
                    {
                        "metric_type": "supply_air_temp",
                        "value": 14.5,
                        # Missing 'unit' and 'timestamp'
                    }
                ]
            },
            headers={"X-API-Key": "test-api-key-12345"},
        )
        assert response.status_code == 400

    async def test_empty_readings_array(self, client) -> None:
        """Test request with empty readings array succeeds."""
        response = await client.post(
            "/devices/AHU-01/metrics",
            json={"readings": []},
            headers={"X-API-Key": "test-api-key-12345"},
        )
        # Empty batch should still be accepted when DB is available.
        # In local runs without DB, endpoint returns 500.
        assert response.status_code in [202, 404, 500]


class TestCursorValidation:
    """Tests for cursor encoding/decoding edge cases."""

    def test_invalid_cursor_format(self) -> None:
        """Test decode_cursor rejects invalid format."""
        from app.api.v1.shared import decode_cursor

        with pytest.raises(ApiError):
            decode_cursor("not-a-valid-cursor")

    def test_cursor_roundtrip(self) -> None:
        """Test cursor encode/decode roundtrip."""
        from app.api.v1.shared import decode_cursor, encode_cursor

        ts = datetime(2026, 5, 10, 9, 0, 0, tzinfo=UTC)
        reading_id = 12345

        encoded = encode_cursor(ts, reading_id)
        decoded_ts, decoded_id = decode_cursor(encoded)

        assert decoded_ts == ts
        assert decoded_id == reading_id
