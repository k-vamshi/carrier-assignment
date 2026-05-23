import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

import { fetchDevices } from '../api/telemetry';

dayjs.extend(relativeTime);

export function DeviceListPage() {
  const devicesQuery = useQuery({
    queryKey: ['devices'],
    queryFn: fetchDevices,
  });

  if (devicesQuery.isLoading) {
    return (
      <section className="rounded-2xl border border-slate-200/60 bg-white/90 p-5 shadow-lg shadow-slate-200/40 md:p-6">
        <h2 className="mb-5 text-xl font-bold text-slate-900 font-display">Devices</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-36 animate-pulse rounded-2xl border border-slate-200/50 bg-gradient-to-r from-slate-100 to-slate-50"
            />
          ))}
        </div>
      </section>
    );
  }

  if (devicesQuery.isError) {
    return (
      <section className="rounded-2xl border border-rose-200/60 bg-rose-50/80 p-6 text-rose-700 shadow-lg shadow-rose-100/40">
        <h2 className="text-xl font-bold font-display">Unable to load devices</h2>
        <p className="mt-2 text-sm font-body">
          Please check your API key and backend connectivity, then refresh this page.
        </p>
      </section>
    );
  }

  const devices = devicesQuery.data?.devices ?? [];

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200/60 bg-white/95 p-4 shadow-lg shadow-slate-200/30 md:p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-600 font-body">
          Carrier
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 font-display md:text-3xl">
          Device Telemetry
        </h1>
        <p className="mt-1 text-sm text-slate-600 font-body">
          Monitor device health, activity, and telemetry trends across your connected systems.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200/60 bg-white/90 p-5 shadow-lg shadow-slate-200/40 md:p-6">
        <h2 className="mb-5 text-xl font-bold text-slate-900 font-display">Devices</h2>

        {devices.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-10 text-center text-slate-600">
            <p className="text-base font-semibold">No devices found</p>
            <p className="mt-1 text-sm">Ingest telemetry first, then reload this page.</p>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {devices.map((device) => (
            <Link
              key={device.device_id}
              to={`/devices/${device.device_id}`}
              className="group relative rounded-2xl border border-slate-200/80 bg-gradient-to-br from-white to-slate-50/60 p-5 transition duration-300 hover:-translate-y-0.5 hover:border-sky-300/80 hover:shadow-lg hover:shadow-sky-100/30"
            >
              <div className="absolute inset-0 rounded-2xl bg-gradient-to-r from-sky-50/0 via-sky-50/0 to-blue-50/0 group-hover:from-sky-50/40 group-hover:via-sky-50/20 group-hover:to-blue-50/40 transition duration-300 pointer-events-none" />
              <div className="relative flex h-full flex-col justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 font-body">
                    Device
                  </p>
                  <p className="mt-1 font-semibold text-lg text-slate-900 transition group-hover:text-sky-700 font-display">
                    {device.device_id}
                  </p>
                  <p className="mt-1 text-sm text-slate-600 font-body">{device.type}</p>
                </div>
                <div className="space-y-1.5 text-xs text-slate-500 font-body">
                  <p>
                    Last seen:{' '}
                    <span className="font-semibold text-slate-700">
                      {device.last_seen ? dayjs(device.last_seen).fromNow() : 'never'}
                    </span>
                  </p>
                  <p>
                    Readings:{' '}
                    <span className="font-semibold text-slate-700">
                      {device.reading_count.toLocaleString()}
                    </span>
                  </p>
                </div>
                <p className="text-xs font-semibold text-sky-700 font-body">View metrics →</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
