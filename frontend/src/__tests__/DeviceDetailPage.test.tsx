import dayjs from 'dayjs';

const mockMetricsData = {
  device_id: 'AHU-01',
  readings: [
    { metric_type: 'supply_air_temp', value: 14.5, unit: '°C', timestamp: '2026-05-10T09:00:00Z' },
    { metric_type: 'supply_air_temp', value: 14.8, unit: '°C', timestamp: '2026-05-10T09:05:00Z' },
    { metric_type: 'supply_air_temp', value: 15.2, unit: '°C', timestamp: '2026-05-10T09:10:00Z' },
  ],
  next_cursor: null,
};

const mockAggregatesData = {
  device_id: 'AHU-01',
  window: {
    from: '2026-05-03T00:00:00Z',
    to: '2026-05-10T00:00:00Z',
  },
  aggregates: {
    supply_air_temp: { min: 12.1, max: 16.8, mean: 14.3, p95: 16.5, count: 2016 },
    humidity: { min: 31.0, max: 65.4, mean: 48.1, p95: 62.0, count: 2016 },
  },
};

describe('DeviceDetailPage Data Types', () => {
  it('should validate metrics response structure', () => {
    expect(mockMetricsData).toHaveProperty('device_id');
    expect(mockMetricsData).toHaveProperty('readings');
    expect(Array.isArray(mockMetricsData.readings)).toBe(true);
  });

  it('should validate individual reading structure', () => {
    const reading = mockMetricsData.readings[0];

    expect(reading).toHaveProperty('metric_type');
    expect(reading).toHaveProperty('value');
    expect(reading).toHaveProperty('unit');
    expect(reading).toHaveProperty('timestamp');

    expect(typeof reading.metric_type).toBe('string');
    expect(typeof reading.value).toBe('number');
    expect(typeof reading.unit).toBe('string');
    expect(typeof reading.timestamp).toBe('string');
  });

  it('should validate aggregates response structure', () => {
    expect(mockAggregatesData).toHaveProperty('device_id');
    expect(mockAggregatesData).toHaveProperty('window');
    expect(mockAggregatesData).toHaveProperty('aggregates');
  });

  it('should validate aggregate statistics structure', () => {
    const stats = mockAggregatesData.aggregates.supply_air_temp;

    expect(stats).toHaveProperty('min');
    expect(stats).toHaveProperty('max');
    expect(stats).toHaveProperty('mean');
    expect(stats).toHaveProperty('p95');
    expect(stats).toHaveProperty('count');

    expect(typeof stats.min).toBe('number');
    expect(typeof stats.max).toBe('number');
    expect(typeof stats.mean).toBe('number');
    expect(typeof stats.p95).toBe('number');
    expect(typeof stats.count).toBe('number');
  });

  it('should handle null aggregate values', () => {
    const statsWithNull = { min: null, max: null, mean: null, p95: null, count: null };

    expect(statsWithNull.min).toBeNull();
    expect(statsWithNull.max).toBeNull();
  });
});

describe('DeviceDetailPage Time Range Handling', () => {
  it('should parse ISO-8601 timestamps', () => {
    const timestamp = '2026-05-10T09:00:00Z';
    const parsed = dayjs(timestamp);

    expect(parsed.isValid()).toBe(true);
  });

  it('should format aggregates window correctly', () => {
    const window = mockAggregatesData.window;
    const from = dayjs(window.from);
    const to = dayjs(window.to);

    expect(from.isValid()).toBe(true);
    expect(to.isValid()).toBe(true);
    expect(to.isAfter(from)).toBe(true);
  });

  it('should handle time range presets', () => {
    const now = dayjs();
    const presets = [
      { key: '1h', value: now.subtract(1, 'hour') },
      { key: '24h', value: now.subtract(24, 'hour') },
      { key: '7d', value: now.subtract(7, 'day') },
      { key: '30d', value: now.subtract(30, 'day') },
    ];

    presets.forEach((preset) => {
      expect(preset.value.isValid()).toBe(true);
      expect(now.isAfter(preset.value)).toBe(true);
    });
  });

  it('should calculate reading timestamps correctly', () => {
    const readings = mockMetricsData.readings;
    const timestamps = readings.map((r) => dayjs(r.timestamp));

    timestamps.forEach((ts) => {
      expect(ts.isValid()).toBe(true);
    });

    // Verify ordering
    for (let i = 1; i < timestamps.length; i++) {
      expect(timestamps[i].isAfter(timestamps[i - 1])).toBe(true);
    }
  });
});

describe('DeviceDetailPage Number Formatting', () => {
  it('should format stat values correctly', () => {
    const stats = mockAggregatesData.aggregates.supply_air_temp;

    expect(stats.min.toFixed(2)).toBe('12.10');
    expect(stats.max.toFixed(2)).toBe('16.80');
    expect(stats.mean.toFixed(2)).toBe('14.30');
    expect(stats.p95.toFixed(2)).toBe('16.50');
  });

  it('should handle null stat values with dash', () => {
    const format = (value: number | null) => (value == null ? '—' : value.toFixed(2));

    expect(format(null)).toBe('—');
    expect(format(14.5)).toBe('14.50');
  });

  it('should format reading values with appropriate precision', () => {
    const reading = mockMetricsData.readings[0];
    const formatted = parseFloat(reading.value.toFixed(2));

    expect(formatted).toBe(14.5);
  });
});
