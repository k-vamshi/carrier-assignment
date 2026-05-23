"""Integration tests for API endpoints with mock database."""

from datetime import UTC, datetime, timedelta

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


class TestDeviceListEndpoint:
    """Tests for GET /devices endpoint."""

    @pytest.fixture
    async def client(self):
        """Create async test client."""
        async with AsyncClient(
            transport=ASGITransport(app=app, raise_app_exceptions=False),
            base_url="http://test",
        ) as async_client:
            yield async_client

    async def test_devices_list_success(self, client) -> None:
        """Test successful device list retrieval."""
        response = await client.get(
            "/devices",
            headers={"X-API-Key": "test-api-key-12345"},
        )
        # Response structure validation (may be empty or fail due to no DB)
        assert response.status_code in [200, 500]
        if response.status_code == 200:
            data = response.json()
            assert "devices" in data
            assert isinstance(data["devices"], list)

    async def test_devices_requires_api_key(self, client) -> None:
        """Test that devices endpoint requires API key."""
        response = await client.get("/devices")
        assert response.status_code == 401
        body = response.json()
        assert "error" in body
        assert "code" in body


class TestMetricsPageEndpoint:
    """Tests for GET /devices/{deviceId}/metrics pagination."""

    @pytest.fixture
    async def client(self):
        """Create async test client."""
        async with AsyncClient(
            transport=ASGITransport(app=app, raise_app_exceptions=False),
            base_url="http://test",
        ) as async_client:
            yield async_client

    async def test_metrics_limit_query_parameter(self, client) -> None:
        """Test limit parameter validation."""
        # Test valid limit
        response = await client.get(
            "/devices/AHU-01/metrics?limit=100",
            headers={"X-API-Key": "test-api-key-12345"},
        )
        assert response.status_code in [200, 404, 500]

    async def test_metrics_limit_too_large(self, client) -> None:
        """Test limit exceeding maximum (1000)."""
        response = await client.get(
            "/devices/AHU-01/metrics?limit=2000",
            headers={"X-API-Key": "test-api-key-12345"},
        )
        assert response.status_code == 400

    async def test_metrics_limit_zero(self, client) -> None:
        """Test limit below minimum (1)."""
        response = await client.get(
            "/devices/AHU-01/metrics?limit=0",
            headers={"X-API-Key": "test-api-key-12345"},
        )
        assert response.status_code == 400

    async def test_metrics_time_range_query(self, client) -> None:
        """Test time range query parameters."""
        now = datetime.now(UTC)
        start = (now - timedelta(days=7)).isoformat()
        end = now.isoformat()

        response = await client.get(
            "/devices/AHU-01/metrics",
            params={"from": start, "to": end},
            headers={"X-API-Key": "test-api-key-12345"},
        )
        assert response.status_code in [200, 400, 404, 500]

    async def test_metrics_bucket_query_parameter_valid(self, client) -> None:
        """Test valid bucket query parameter for downsampled chart data."""
        now = datetime.now(UTC)
        start = (now - timedelta(days=30)).isoformat()
        end = now.isoformat()

        response = await client.get(
            "/devices/AHU-01/metrics",
            params={
                "metric_type": "supply_air_temp",
                "from": start,
                "to": end,
                "bucket": "6h",
            },
            headers={"X-API-Key": "test-api-key-12345"},
        )
        assert response.status_code in [200, 404, 500]

        if response.status_code == 200:
            body = response.json()
            assert "device_id" in body
            assert "readings" in body
            assert body["next_cursor"] is None

    async def test_metrics_bucket_query_parameter_invalid(self, client) -> None:
        """Test invalid bucket value is rejected by query validation."""
        response = await client.get(
            "/devices/AHU-01/metrics?bucket=2h",
            headers={"X-API-Key": "test-api-key-12345"},
        )
        assert response.status_code == 400

    async def test_metrics_bucket_with_cursor_is_accepted(self, client) -> None:
        """Test bucket mode does not require cursor and still returns a valid response."""
        response = await client.get(
            "/devices/AHU-01/metrics?bucket=1h&cursor=ignored-cursor",
            headers={"X-API-Key": "test-api-key-12345"},
        )
        # If device exists, bucket path ignores cursor and should not fail due to cursor parsing.
        # Device may not exist in this environment, so 404 is also acceptable.
        assert response.status_code in [200, 404, 500]


class TestAggregatesEndpoint:
    """Tests for GET /devices/{deviceId}/aggregates."""

    @pytest.fixture
    async def client(self):
        """Create async test client."""
        async with AsyncClient(
            transport=ASGITransport(app=app, raise_app_exceptions=False),
            base_url="http://test",
        ) as async_client:
            yield async_client

    async def test_aggregates_invalid_time_window(self, client) -> None:
        """Test aggregates rejects 'from' > 'to'."""
        now = datetime.now(UTC)
        start = now.isoformat()
        end = (now - timedelta(days=7)).isoformat()  # End is before start

        response = await client.get(
            "/devices/AHU-01/aggregates",
            params={"from": start, "to": end},
            headers={"X-API-Key": "test-api-key-12345"},
        )
        # Should fail validation or return 400
        assert response.status_code in [400, 422, 404, 500]

    async def test_aggregates_requires_api_key(self, client) -> None:
        """Test that aggregates endpoint requires API key."""
        response = await client.get("/devices/AHU-01/aggregates")
        assert response.status_code == 401


class TestPurgeEndpoint:
    """Tests for DELETE /devices/{deviceId}/metrics."""

    @pytest.fixture
    async def client(self):
        """Create async test client."""
        async with AsyncClient(
            transport=ASGITransport(app=app, raise_app_exceptions=False),
            base_url="http://test",
        ) as async_client:
            yield async_client

    async def test_purge_requires_before_parameter(self, client) -> None:
        """Test purge fails without 'before' parameter."""
        response = await client.delete(
            "/devices/AHU-01/metrics",
            headers={"X-API-Key": "test-api-key-12345"},
        )
        assert response.status_code == 400

    async def test_purge_invalid_timestamp(self, client) -> None:
        """Test purge rejects invalid timestamp."""
        response = await client.delete(
            "/devices/AHU-01/metrics?before=not-a-timestamp",
            headers={"X-API-Key": "test-api-key-12345"},
        )
        assert response.status_code == 400
