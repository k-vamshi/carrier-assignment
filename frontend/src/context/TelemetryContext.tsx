import { createContext } from 'react';

import { metricCatalog, timeRangePresets } from './telemetry-config';

export type TimeRangePreset = {
  key: '1h' | '24h' | '7d' | '30d';
  label: string;
  hours: number;
};

export type TelemetryContextValue = {
  metricCatalog: Record<string, string[]>;
  timeRangePresets: TimeRangePreset[];
};

export const telemetryContextValue: TelemetryContextValue = { metricCatalog, timeRangePresets };

export const TelemetryContext = createContext<TelemetryContextValue>(telemetryContextValue);
