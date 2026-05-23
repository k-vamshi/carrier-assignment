import { useEffect, useMemo, useState } from 'react';

import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';

import {
  fetchDeviceAggregates,
  fetchDeviceMetricsBucketed,
  fetchDeviceMetricsPage,
  type AggregatesResponse,
  type MetricsPageResponse,
} from '../api/telemetry';
import type { TimeRangePreset } from '../context/TelemetryContext';
import { useTelemetryContext } from '../context/useTelemetryContext';

// Auto-select a bucket interval that keeps the chart at a reasonable point density.
const BUCKET_FOR_RANGE: Record<TimeRangePreset['key'], '5m' | '15m' | '1h' | '6h' | '1d'> = {
  '1h': '5m',
  '24h': '15m',
  '7d': '1h',
  '30d': '6h',
};

function toWindowIso(range: TimeRangePreset) {
  const to = dayjs();
  const from = to.subtract(range.hours, 'hour');
  return {
    from: from.toISOString(),
    to: to.toISOString(),
  };
}

export function useDeviceSelection(
  deviceId: string,
  initial?: {
    initialMetricType?: string;
    initialTimeRangeKey?: TimeRangePreset['key'];
  },
) {
  const { metricCatalog, timeRangePresets } = useTelemetryContext();
  const metricOptions = useMemo(() => metricCatalog[deviceId] ?? [], [metricCatalog, deviceId]);

  const initialTimeRangeKey =
    initial?.initialTimeRangeKey &&
    timeRangePresets.some((preset) => preset.key === initial.initialTimeRangeKey)
      ? initial.initialTimeRangeKey
      : '24h';

  const initialMetricType =
    initial?.initialMetricType && metricOptions.includes(initial.initialMetricType)
      ? initial.initialMetricType
      : (metricOptions[0] ?? '');

  const [metricType, setMetricType] = useState<string>(initialMetricType);
  const [timeRangeKey, setTimeRangeKey] = useState<TimeRangePreset['key']>(initialTimeRangeKey);

  const timeRange = useMemo(
    () => timeRangePresets.find((preset) => preset.key === timeRangeKey) ?? timeRangePresets[1],
    [timeRangeKey, timeRangePresets],
  );

  const windowIso = useMemo(() => toWindowIso(timeRange), [timeRange]);

  const bucket = BUCKET_FOR_RANGE[timeRangeKey];

  // Keep metricType in sync when device changes
  useEffect(() => {
    if (metricOptions.length > 0 && !metricOptions.includes(metricType)) {
      setMetricType(metricOptions[0]);
    }
  }, [metricOptions, metricType]);

  return {
    metricOptions,
    metricType,
    setMetricType,
    timeRangePresets,
    timeRangeKey,
    setTimeRangeKey,
    windowIso,
    bucket,
  };
}

/** Used by the chart — fetches bucketed (downsampled) data in a single request. */
export function useDeviceMetricsQuery(
  deviceId: string,
  metricType: string,
  windowIso: { from: string; to: string },
  bucket: '5m' | '15m' | '1h' | '6h' | '1d',
) {
  return useQuery<MetricsPageResponse>({
    queryKey: [
      'device-metrics-bucketed',
      deviceId,
      metricType,
      windowIso.from,
      windowIso.to,
      bucket,
    ],
    queryFn: () =>
      fetchDeviceMetricsBucketed(deviceId, {
        metricType,
        from: windowIso.from,
        to: windowIso.to,
        bucket,
      }),
    enabled: Boolean(deviceId && metricType),
  });
}

/** Used by the raw metrics table — returns one page of readings with a cursor for next page. */
export function useDeviceMetricsPageQuery(
  deviceId: string,
  metricType: string,
  windowIso: { from: string; to: string },
  cursor: string | undefined,
) {
  return useQuery<MetricsPageResponse>({
    queryKey: ['device-metrics-raw', deviceId, metricType, windowIso.from, windowIso.to, cursor],
    queryFn: () =>
      fetchDeviceMetricsPage(deviceId, {
        metricType,
        from: windowIso.from,
        to: windowIso.to,
        cursor,
        limit: 50,
      }),
    enabled: Boolean(deviceId && metricType),
    placeholderData: (prev) => prev, // keep previous page visible while loading next
  });
}

export function useDeviceAggregatesQuery(
  deviceId: string,
  windowIso: { from: string; to: string },
) {
  return useQuery<AggregatesResponse>({
    queryKey: ['device-aggregates', deviceId, windowIso.from, windowIso.to],
    queryFn: () => fetchDeviceAggregates(deviceId, windowIso),
    enabled: Boolean(deviceId),
  });
}
