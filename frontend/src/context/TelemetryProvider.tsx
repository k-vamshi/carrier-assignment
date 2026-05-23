import type { ReactNode } from 'react';

import { TelemetryContext, telemetryContextValue } from './TelemetryContext';

export function TelemetryProvider({ children }: { children: ReactNode }) {
  return (
    <TelemetryContext.Provider value={telemetryContextValue}>{children}</TelemetryContext.Provider>
  );
}
