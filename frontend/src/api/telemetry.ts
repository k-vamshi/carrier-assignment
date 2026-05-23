import { apiClient } from './client';

export type DeviceSummary = {
  device_id: string;
  type: string;
  last_seen: string | null;
  reading_count: number;
};

export type MetricPoint = {
  metric_type: string;
  value: number;
  unit: string;
  timestamp: string;
};

export type MetricsPageResponse = {
  device_id: string;
  readings: MetricPoint[];
  next_cursor: string | null;
};

export type AggregateStats = {
  min: number | null;
  max: number | null;
  mean: number | null;
  p95: number | null;
  count: number | null;
};

export type AggregatesResponse = {
  device_id: string;
  window: {
    from: string;
    to: string;
  };
  aggregates: Record<string, AggregateStats>;
};

export type MetricsQueryParams = {
  metricType?: string;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
  bucket?: '5m' | '15m' | '1h' | '6h' | '1d';
};

export async function fetchDevices(): Promise<{ devices: DeviceSummary[] }> {
  const { data } = await apiClient.get('/devices');
  return data;
}

/**
 * Fetch downsampled (bucketed) readings for the chart.
 * The backend groups readings into AVG-per-bucket and returns them oldest→newest.
 * No pagination — the full window is always returned in one response.
 */
export async function fetchDeviceMetricsBucketed(
  deviceId: string,
  params: MetricsQueryParams,
): Promise<MetricsPageResponse> {
  const { data } = await apiClient.get(`/devices/${deviceId}/metrics`, {
    params: {
      metric_type: params.metricType,
      from: params.from,
      to: params.to,
      bucket: params.bucket,
    },
  });
  return data;
}

/**
 * Fetch one page of raw readings for the table view.
 * Uses cursor-based pagination; pass `cursor` to advance pages.
 */
export async function fetchDeviceMetricsPage(
  deviceId: string,
  params: MetricsQueryParams,
): Promise<MetricsPageResponse> {
  const { data } = await apiClient.get(`/devices/${deviceId}/metrics`, {
    params: {
      metric_type: params.metricType,
      from: params.from,
      to: params.to,
      limit: params.limit ?? 50,
      cursor: params.cursor,
    },
  });
  return data;
}

export async function fetchDeviceAggregates(
  deviceId: string,
  params: { from: string; to: string },
): Promise<AggregatesResponse> {
  const { data } = await apiClient.get(`/devices/${deviceId}/aggregates`, {
    params,
  });
  return data;
}
