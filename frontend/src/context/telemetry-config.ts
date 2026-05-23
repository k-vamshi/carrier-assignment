import type { TimeRangePreset } from './TelemetryContext';

export const metricCatalog: Record<string, string[]> = {
  'AHU-01': ['supply_air_temp', 'return_air_temp', 'humidity', 'co2_ppm'],
  'CHILLER-01': ['chilled_water_temp', 'power_kw', 'cop'],
  'METER-ELEC-01': ['power_kw', 'power_factor', 'energy_kwh_cumulative'],
};

export const timeRangePresets: TimeRangePreset[] = [
  { key: '1h', label: 'Last 1 h', hours: 1 },
  { key: '24h', label: 'Last 24 h', hours: 24 },
  { key: '7d', label: 'Last 7 days', hours: 24 * 7 },
  { key: '30d', label: 'Last 30 days', hours: 24 * 30 },
];
