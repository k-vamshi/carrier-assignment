import { useCallback, useEffect, useRef, useState } from 'react';

import dayjs from 'dayjs';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import type { MetricPoint } from '../api/telemetry';
import { useDeviceMetricsPageQuery, useDeviceSelection } from '../hooks/useDeviceTelemetry';

function formatMetricLabel(metricType: string) {
  return metricType
    .split('_')
    .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
    .join(' ');
}

export function MetricsRawPage() {
  const { deviceId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialMetricType = searchParams.get('metric') ?? undefined;
  const initialTimeRangeKey =
    (searchParams.get('range') as '1h' | '24h' | '7d' | '30d' | null) ?? undefined;

  const {
    metricOptions,
    metricType,
    setMetricType,
    timeRangePresets,
    timeRangeKey,
    setTimeRangeKey,
    windowIso,
  } = useDeviceSelection(deviceId, {
    initialMetricType,
    initialTimeRangeKey,
  });

  // Accumulated readings across all fetched pages.
  const [allReadings, setAllReadings] = useState<MetricPoint[]>([]);
  // The cursor to pass for the next page fetch. undefined = first page.
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  // Whether we've exhausted all pages.
  const [hasMore, setHasMore] = useState(true);

  const sentinelRef = useRef<HTMLDivElement>(null);

  const query = useDeviceMetricsPageQuery(deviceId, metricType, windowIso, cursor);

  // Append new page results to accumulated list when a query succeeds.
  useEffect(() => {
    if (!query.data) return;
    setAllReadings((prev) => [...prev, ...query.data.readings]);
    if (query.data.next_cursor) {
      setHasMore(true);
    } else {
      setHasMore(false);
    }
    // Only run when the query data reference changes (i.e. a new page arrived).
  }, [query.data]);

  // Reset everything when metric type or time range changes.
  function resetAndFilter(fn: () => void) {
    fn();
    setAllReadings([]);
    setCursor(undefined);
    setHasMore(true);
  }

  const updateSelectionSearch = (nextMetric: string, nextRange: '1h' | '24h' | '7d' | '30d') => {
    setSearchParams({ metric: nextMetric, range: nextRange }, { replace: true });
  };

  function handleMetricChange(value: string) {
    resetAndFilter(() => {
      setMetricType(value);
      updateSelectionSearch(value, timeRangeKey);
    });
  }

  function handleRangeChange(key: typeof timeRangeKey) {
    resetAndFilter(() => {
      setTimeRangeKey(key);
      updateSelectionSearch(metricType, key);
    });
  }

  // IntersectionObserver: when sentinel enters the viewport, advance to next cursor.
  const loadNext = useCallback(() => {
    if (!query.isFetching && hasMore && query.data?.next_cursor) {
      setCursor(query.data.next_cursor);
    }
  }, [query.isFetching, hasMore, query.data?.next_cursor]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadNext();
      },
      { rootMargin: '200px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadNext]);

  const isInitialLoad = query.isLoading && allReadings.length === 0;

  return (
    <section className="rounded-2xl border border-slate-200/60 bg-white/90 p-4 shadow-lg shadow-slate-200/40 md:p-6">
      <div className="flex flex-col gap-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 font-display">{deviceId}</h2>
            <p className="text-sm text-slate-500 font-body">Raw readings</p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              className="inline-flex items-center rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-semibold text-sky-700 transition hover:border-sky-300 hover:bg-sky-100 font-body"
              to={`/devices/${deviceId}?metric=${encodeURIComponent(metricType)}&range=${encodeURIComponent(timeRangeKey)}`}
            >
              Back to chart view
            </Link>
            <Link
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 font-body"
              to="/"
            >
              Back to devices
            </Link>
          </div>
        </div>

        {/* Filters */}
        <div className="grid gap-3 rounded-xl border border-slate-200/60 bg-slate-50/70 p-3 lg:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <label
              className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-600 font-body"
              htmlFor="metric-type-raw"
            >
              Metric
            </label>
            <select
              id="metric-type-raw"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-body outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              value={metricType}
              onChange={(e) => handleMetricChange(e.target.value)}
            >
              {metricOptions.map((m) => (
                <option key={m} value={m}>
                  {formatMetricLabel(m)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600 font-body">
              Time range
            </p>
            <div className="flex flex-wrap gap-1.5">
              {timeRangePresets.map((preset) => {
                const active = preset.key === timeRangeKey;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => handleRangeChange(preset.key)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition font-body ${
                      active
                        ? 'border-sky-500 bg-sky-600 text-white shadow-sm shadow-sky-200/50'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-sky-300 hover:text-sky-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Table */}
        {isInitialLoad ? (
          <p className="py-8 text-center text-sm text-slate-400 font-body">Loading…</p>
        ) : query.isError && allReadings.length === 0 ? (
          <p className="py-8 text-center text-sm text-rose-600 font-body">
            Failed to load readings.
          </p>
        ) : allReadings.length === 0 ? (
          <p className="py-8 text-center text-sm text-amber-700 font-body">
            No readings in this time range.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200/60">
            <table className="w-full text-sm font-body">
              <thead className="sticky top-0 bg-slate-50 text-left shadow-sm">
                <tr>
                  <th className="px-4 py-2.5 font-semibold text-slate-600">Timestamp</th>
                  <th className="px-4 py-2.5 font-semibold text-slate-600">Metric</th>
                  <th className="px-4 py-2.5 font-semibold text-slate-600 text-right">Value</th>
                  <th className="px-4 py-2.5 font-semibold text-slate-600">Unit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allReadings.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-4 py-2.5 text-slate-700 tabular-nums">
                      {dayjs(r.timestamp).format('YYYY-MM-DD HH:mm:ss')}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">
                      {formatMetricLabel(r.metric_type)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-900 font-semibold text-right tabular-nums">
                      {r.value.toFixed(3)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-400">{r.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Infinite scroll sentinel + status */}
        <div ref={sentinelRef} className="flex justify-center py-2">
          {query.isFetching && (
            <span className="text-xs text-slate-400 font-body">Loading more…</span>
          )}
          {!hasMore && allReadings.length > 0 && (
            <span className="text-xs text-slate-400 font-body">
              {allReadings.length} readings loaded
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
