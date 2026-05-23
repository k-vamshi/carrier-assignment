import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { DeviceDetailPage } from '../pages/DeviceDetailPage';
import { MetricsRawPage } from '../pages/MetricsRawPage';

const fixedSelection = {
  metricOptions: ['supply_air_temp', 'humidity'],
  setMetricType: jest.fn(),
  timeRangePresets: [
    { key: '1h', label: 'Last 1 h', hours: 1 },
    { key: '24h', label: 'Last 24 h', hours: 24 },
    { key: '7d', label: 'Last 7 days', hours: 24 * 7 },
    { key: '30d', label: 'Last 30 days', hours: 24 * 30 },
  ],
  setTimeRangeKey: jest.fn(),
  windowIso: { from: '2026-05-01T00:00:00Z', to: '2026-05-31T00:00:00Z' },
  bucket: '15m' as const,
};

const fixedMetricsQuery = {
  data: {
    readings: [
      {
        metric_type: 'supply_air_temp',
        value: 14.2,
        unit: '°C',
        timestamp: '2026-05-10T09:00:00Z',
      },
    ],
  },
  isLoading: false,
  isError: false,
  refetch: jest.fn(),
};

const fixedAggregatesQuery = {
  data: {
    aggregates: {
      supply_air_temp: { min: 12, max: 16, mean: 14, p95: 15, count: 10 },
    },
  },
  isError: false,
};

const fixedMetricsPageQuery = {
  data: {
    readings: [
      {
        metric_type: 'supply_air_temp',
        value: 14.2,
        unit: '°C',
        timestamp: '2026-05-10T09:00:00Z',
      },
    ],
    next_cursor: null,
  },
  isLoading: false,
  isError: false,
  isFetching: false,
};

jest.mock('recharts', () => ({
  CartesianGrid: () => null,
  Line: () => null,
  LineChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));

jest.mock('../hooks/useDeviceTelemetry', () => ({
  useDeviceSelection: (
    _deviceId: string,
    initial?: { initialMetricType?: string; initialTimeRangeKey?: '1h' | '24h' | '7d' | '30d' },
  ) => ({
    ...fixedSelection,
    metricType: initial?.initialMetricType ?? 'supply_air_temp',
    timeRangeKey: initial?.initialTimeRangeKey ?? '24h',
  }),
  useDeviceMetricsQuery: () => fixedMetricsQuery,
  useDeviceAggregatesQuery: () => fixedAggregatesQuery,
  useDeviceMetricsPageQuery: () => fixedMetricsPageQuery,
}));

describe('filter-aware navigation links', () => {
  beforeAll(() => {
    class MockIntersectionObserver {
      observe() {}
      disconnect() {}
      unobserve() {}
    }
    // @ts-expect-error test shim
    global.IntersectionObserver = MockIntersectionObserver;
  });

  it('DeviceDetailPage links to raw readings with metric and range query params', () => {
    render(
      <MemoryRouter
        initialEntries={['/devices/AHU-01?metric=humidity&range=7d']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/devices/:deviceId" element={<DeviceDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const rawLink = screen.getByRole('link', { name: /view raw readings/i });
    expect(rawLink).toHaveAttribute('href', '/devices/AHU-01/readings?metric=humidity&range=7d');

    const backLink = screen.getByRole('link', { name: /back to devices/i });
    expect(backLink).toHaveAttribute('href', '/');
  });

  it('MetricsRawPage links back to chart preserving metric and range', () => {
    render(
      <MemoryRouter
        initialEntries={['/devices/AHU-01/readings?metric=humidity&range=30d']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/devices/:deviceId/readings" element={<MetricsRawPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const chartLink = screen.getByRole('link', { name: /back to chart view/i });
    expect(chartLink).toHaveAttribute('href', '/devices/AHU-01?metric=humidity&range=30d');

    const devicesLink = screen.getByRole('link', { name: /back to devices/i });
    expect(devicesLink).toHaveAttribute('href', '/');
  });
});
