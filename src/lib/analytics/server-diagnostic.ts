export interface AnalyticsServerDiagnosticSnapshot {
  received: number;
  validated: number;
  forwarded: number;
  rejectedInvalid: number;
  rejectedConsent: number;
  rejectedOrigin: number;
  rejectedRateLimited: number;
  rejectedDuplicate: number;
  rejectedPayloadSize: number;
  droppedNoProvider: number;
  providerErrors: number;
}

export const serverDiagnostics: AnalyticsServerDiagnosticSnapshot = {
  received: 0,
  validated: 0,
  forwarded: 0,
  rejectedInvalid: 0,
  rejectedConsent: 0,
  rejectedOrigin: 0,
  rejectedRateLimited: 0,
  rejectedDuplicate: 0,
  rejectedPayloadSize: 0,
  droppedNoProvider: 0,
  providerErrors: 0,
};

export function getAnalyticsServerDiagnostics(): Readonly<AnalyticsServerDiagnosticSnapshot> {
  return { ...serverDiagnostics };
}

export function resetAnalyticsServerDiagnostics(): void {
  for (const key of Object.keys(serverDiagnostics) as Array<keyof AnalyticsServerDiagnosticSnapshot>) {
    serverDiagnostics[key] = 0;
  }
}
