"""Unit tests for aggregation logic and edge cases."""

from app.api.v1.shared import percentile


class TestPercentileCalculation:
    """Tests for percentile computation utility."""

    def test_percentile_happy_path(self) -> None:
        """Test percentile calculation with normal data."""
        values = [1.0, 2.0, 3.0, 4.0, 5.0]
        p95 = percentile(values, 0.95)
        assert p95 is not None
        assert 4.8 <= p95 <= 5.0  # P95 of [1-5] should be near 5

    def test_percentile_empty_list(self) -> None:
        """Test percentile returns None for empty list."""
        result = percentile([], 0.95)
        assert result is None

    def test_percentile_single_value(self) -> None:
        """Test percentile with single value."""
        result = percentile([42.0], 0.95)
        assert result == 42.0

    def test_percentile_two_values(self) -> None:
        """Test percentile with two values."""
        result = percentile([10.0, 20.0], 0.95)
        assert result is not None
        assert 19.0 <= result <= 20.0

    def test_percentile_p50_median(self) -> None:
        """Test P50 (median) calculation."""
        values = [1.0, 2.0, 3.0, 4.0, 5.0]
        p50 = percentile(values, 0.50)
        assert p50 == 3.0

    def test_percentile_p0_minimum(self) -> None:
        """Test P0 (minimum) calculation."""
        values = [1.0, 2.0, 3.0]
        p0 = percentile(values, 0.0)
        assert p0 == 1.0

    def test_percentile_large_dataset(self) -> None:
        """Test percentile with large dataset."""
        values = [float(i) for i in range(1, 1001)]
        p95 = percentile(values, 0.95)
        assert p95 is not None
        assert 949 <= p95 <= 951  # P95 of 1-1000
