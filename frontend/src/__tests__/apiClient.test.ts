import {
  fetchDeviceAggregates,
  fetchDeviceMetricsBucketed,
  fetchDeviceMetricsPage,
  fetchDevices,
} from '../api/telemetry';

const getMock = jest.fn();

jest.mock('../api/client', () => ({
  apiClient: {
    get: (...args: unknown[]) => getMock(...args),
  },
}));

describe('telemetry API calls', () => {
  beforeEach(() => {
    getMock.mockReset();
  });

  it('fetchDevices calls /devices', async () => {
    getMock.mockResolvedValueOnce({ data: { devices: [] } });

    const result = await fetchDevices();

    expect(getMock).toHaveBeenCalledWith('/devices');
    expect(result).toEqual({ devices: [] });
  });

  it('fetchDeviceMetricsBucketed sends bucket params and no cursor/limit', async () => {
    getMock.mockResolvedValueOnce({
      data: { device_id: 'AHU-01', readings: [], next_cursor: null },
    });

    await fetchDeviceMetricsBucketed('AHU-01', {
      metricType: 'supply_air_temp',
      from: '2026-05-01T00:00:00Z',
      to: '2026-05-31T00:00:00Z',
      bucket: '6h',
    });

    expect(getMock).toHaveBeenCalledWith('/devices/AHU-01/metrics', {
      params: {
        metric_type: 'supply_air_temp',
        from: '2026-05-01T00:00:00Z',
        to: '2026-05-31T00:00:00Z',
        bucket: '6h',
      },
    });
  });

  it('fetchDeviceMetricsPage sends cursor + default limit=50', async () => {
    getMock.mockResolvedValueOnce({
      data: { device_id: 'AHU-01', readings: [], next_cursor: 'abc' },
    });

    await fetchDeviceMetricsPage('AHU-01', {
      metricType: 'supply_air_temp',
      from: '2026-05-01T00:00:00Z',
      to: '2026-05-31T00:00:00Z',
      cursor: 'cursor-1',
    });

    expect(getMock).toHaveBeenCalledWith('/devices/AHU-01/metrics', {
      params: {
        metric_type: 'supply_air_temp',
        from: '2026-05-01T00:00:00Z',
        to: '2026-05-31T00:00:00Z',
        limit: 50,
        cursor: 'cursor-1',
      },
    });
  });

  it('fetchDeviceMetricsPage respects explicit limit', async () => {
    getMock.mockResolvedValueOnce({
      data: { device_id: 'AHU-01', readings: [], next_cursor: null },
    });

    await fetchDeviceMetricsPage('AHU-01', {
      metricType: 'supply_air_temp',
      from: '2026-05-01T00:00:00Z',
      to: '2026-05-31T00:00:00Z',
      limit: 200,
    });

    expect(getMock).toHaveBeenCalledWith('/devices/AHU-01/metrics', {
      params: {
        metric_type: 'supply_air_temp',
        from: '2026-05-01T00:00:00Z',
        to: '2026-05-31T00:00:00Z',
        limit: 200,
        cursor: undefined,
      },
    });
  });

  it('fetchDeviceAggregates sends window params', async () => {
    getMock.mockResolvedValueOnce({
      data: {
        device_id: 'AHU-01',
        window: { from: '2026-05-01T00:00:00Z', to: '2026-05-31T00:00:00Z' },
        aggregates: {},
      },
    });

    await fetchDeviceAggregates('AHU-01', {
      from: '2026-05-01T00:00:00Z',
      to: '2026-05-31T00:00:00Z',
    });

    expect(getMock).toHaveBeenCalledWith('/devices/AHU-01/aggregates', {
      params: {
        from: '2026-05-01T00:00:00Z',
        to: '2026-05-31T00:00:00Z',
      },
    });
  });
});
