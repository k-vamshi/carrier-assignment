import { useContext } from 'react';

import { TelemetryContext } from './TelemetryContext';

export function useTelemetryContext() {
  return useContext(TelemetryContext);
}
