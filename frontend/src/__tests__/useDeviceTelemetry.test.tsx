import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

import { TelemetryContext, type TelemetryContextValue } from '../context/TelemetryContext';
import { useDeviceSelection } from '../hooks/useDeviceTelemetry';

jest.mock('../api/telemetry', () => ({
  fetchDeviceAggregates: jest.fn(),
  fetchDeviceMetricsBucketed: jest.fn(),
  fetchDeviceMetricsPage: jest.fn(),
}));

const contextValue: TelemetryContextValue = {
  metricCatalog: {
    'AHU-01': ['supply_air_temp', 'humidity'],
  },
  timeRangePresets: [
    { key: '1h', label: 'Last 1 h', hours: 1 },
    { key: '24h', label: 'Last 24 h', hours: 24 },
    { key: '7d', label: 'Last 7 days', hours: 24 * 7 },
    { key: '30d', label: 'Last 30 days', hours: 24 * 30 },
  ],
};

function wrapper({ children }: { children: ReactNode }) {
  return <TelemetryContext.Provider value={contextValue}>{children}</TelemetryContext.Provider>;
}

describe('useDeviceSelection', () => {
  it('uses valid initial metric and range from URL state', () => {
    const { result } = renderHook(
      () =>
        useDeviceSelection('AHU-01', {
          initialMetricType: 'humidity',
          initialTimeRangeKey: '7d',
        }),
      { wrapper },
    );

    expect(result.current.metricType).toBe('humidity');
    expect(result.current.timeRangeKey).toBe('7d');
    expect(result.current.bucket).toBe('1h');
  });

  it('falls back to defaults when initial values are invalid', () => {
    const { result } = renderHook(
      () =>
        useDeviceSelection('AHU-01', {
          initialMetricType: 'invalid_metric',
          initialTimeRangeKey: '24h',
        }),
      { wrapper },
    );

    expect(result.current.metricType).toBe('supply_air_temp');
    expect(result.current.timeRangeKey).toBe('24h');
    expect(result.current.bucket).toBe('15m');
  });

  it('updates bucket mapping when time range changes', () => {
    const { result } = renderHook(() => useDeviceSelection('AHU-01'), { wrapper });

    expect(result.current.timeRangeKey).toBe('24h');
    expect(result.current.bucket).toBe('15m');

    act(() => result.current.setTimeRangeKey('30d'));
    expect(result.current.bucket).toBe('6h');

    act(() => result.current.setTimeRangeKey('1h'));
    expect(result.current.bucket).toBe('5m');
  });

  it('returns empty metric when device has no catalog entry', () => {
    const { result } = renderHook(() => useDeviceSelection('UNKNOWN-DEVICE'), { wrapper });

    expect(result.current.metricOptions).toEqual([]);
    expect(result.current.metricType).toBe('');
  });
});
