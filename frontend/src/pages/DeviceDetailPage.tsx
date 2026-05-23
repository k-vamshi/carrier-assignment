import { useMemo } from 'react';

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import dayjs from 'dayjs';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import {
  useDeviceAggregatesQuery,
  useDeviceMetricsQuery,
  useDeviceSelection,
} from '../hooks/useDeviceTelemetry';

function formatMetricLabel(metricType: string) {
  return metricType
    .split('_')
    .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
    .join(' ');
}

function formatStat(value: number | null | undefined) {
  return value == null ? '—' : value.toFixed(2);
}

export function DeviceDetailPage() {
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
    bucket,
  } = useDeviceSelection(deviceId, {
    initialMetricType,
    initialTimeRangeKey,
  });

  const updateSelectionSearch = (nextMetric: string, nextRange: '1h' | '24h' | '7d' | '30d') => {
    setSearchParams({ metric: nextMetric, range: nextRange }, { replace: true });
  };

  const handleMetricChange = (nextMetric: string) => {
    setMetricType(nextMetric);
    updateSelectionSearch(nextMetric, timeRangeKey);
  };

  const handleRangeChange = (nextRange: '1h' | '24h' | '7d' | '30d') => {
    setTimeRangeKey(nextRange);
    updateSelectionSearch(metricType, nextRange);
  };

  const metricsQuery = useDeviceMetricsQuery(deviceId, metricType, windowIso, bucket);
  const aggregatesQuery = useDeviceAggregatesQuery(deviceId, windowIso);

  const chartData = useMemo(() => {
    return (
      metricsQuery.data?.readings?.map((point) => ({
        ...point,
        label:
          timeRangeKey === '1h' || timeRangeKey === '24h'
            ? dayjs(point.timestamp).format('HH:mm')
            : dayjs(point.timestamp).format('MMM D, HH:mm'),
      })) ?? []
    );
  }, [metricsQuery.data, timeRangeKey]);

  const selectedStats = metricType ? aggregatesQuery.data?.aggregates?.[metricType] : undefined;
  const selectedUnit = metricsQuery.data?.readings?.[0]?.unit ?? '';

  return (
    <section className="rounded-2xl border border-slate-200/60 bg-white/90 p-4 shadow-lg shadow-slate-200/40 md:h-[calc(100vh-3.5rem)] md:overflow-hidden md:p-5">
      <div className="flex h-full min-h-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-bold text-slate-900 font-display">{deviceId}</h2>
          <div className="flex items-center gap-4">
            <Link
              className="inline-flex items-center rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-semibold text-sky-700 transition hover:border-sky-300 hover:bg-sky-100 font-body"
              to={`/devices/${deviceId}/readings?metric=${encodeURIComponent(metricType)}&range=${encodeURIComponent(timeRangeKey)}`}
            >
              View raw readings
            </Link>
            <Link
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 font-body"
              to="/"
            >
              Back to devices
            </Link>
          </div>
        </div>

        <div className="grid gap-3 rounded-xl border border-slate-200/60 bg-slate-50/70 p-3 lg:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <label
              className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-600 font-body"
              htmlFor="metric-type"
            >
              Metric
            </label>
            <select
              id="metric-type"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-body outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              value={metricType}
              onChange={(event) => handleMetricChange(event.target.value)}
            >
              {metricOptions.map((metric) => (
                <option key={metric} value={metric}>
                  {formatMetricLabel(metric)}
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

        {metricOptions.length === 0 ? (
          <div className="rounded-xl border border-amber-200/60 bg-amber-50/80 p-4 text-amber-800 font-body text-sm">
            No metric catalog is configured for this device.
          </div>
        ) : null}

        {metricsQuery.isError ? (
          <div className="rounded-xl border border-rose-200/60 bg-rose-50/80 p-4 text-rose-700">
            <p className="font-semibold font-body">Failed to load chart data.</p>
            <button
              type="button"
              onClick={() => metricsQuery.refetch()}
              className="mt-3 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 transition font-body"
            >
              Retry
            </button>
          </div>
        ) : null}

        {metricsQuery.isLoading ? (
          <div className="h-72 animate-pulse rounded-2xl border border-slate-200/50 bg-gradient-to-br from-slate-100 to-slate-50" />
        ) : null}

        {!metricsQuery.isLoading && !metricsQuery.isError ? (
          <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-h-0 rounded-2xl border border-slate-200/50 bg-white p-3 shadow-sm shadow-slate-100 md:p-4">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="4 4" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#94a3b8"
                    minTickGap={28}
                    style={{ fontSize: '11px' }}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    tickFormatter={(value) => `${value}`}
                    label={{
                      value: selectedUnit,
                      angle: -90,
                      position: 'insideLeft',
                      fill: '#64748b',
                      fontSize: 11,
                    }}
                    style={{ fontSize: '11px' }}
                  />
                  <Tooltip
                    formatter={(value: number) => [value.toFixed(2), metricType]}
                    labelFormatter={(value) => `Time: ${value}`}
                    contentStyle={{
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: 8,
                      boxShadow: '0 10px 25px rgba(0,0,0,0.08)',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke="#0284c7"
                    strokeWidth={2.25}
                    dot={false}
                    isAnimationActive
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1 lg:gap-3">
              {[
                { label: 'Min', value: selectedStats?.min },
                { label: 'Max', value: selectedStats?.max },
                { label: 'Mean', value: selectedStats?.mean },
                { label: 'P95', value: selectedStats?.p95 },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-slate-200/60 bg-gradient-to-br from-white to-slate-50/50 p-3"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 font-body">
                    {stat.label}
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-slate-900 font-display">
                    {formatStat(stat.value)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {!metricsQuery.isLoading && !metricsQuery.isError && chartData.length === 0 ? (
          <div className="rounded-xl border border-amber-200/60 bg-amber-50/80 p-4 text-sm text-amber-800 font-body">
            No readings found for this metric in the selected time range.
          </div>
        ) : null}

        {aggregatesQuery.isError ? (
          <p className="text-sm text-rose-600 font-body">
            Aggregate stats could not be loaded for this window.
          </p>
        ) : null}
      </div>
    </section>
  );
}
