export type AnalyticsConsent = 'unknown' | 'granted' | 'denied';

export const ANALYTICS_CONSENT_STORAGE_KEY = 've_analytics_consent';

let memoryConsent: AnalyticsConsent = 'unknown';

function normaliseConsent(value: string | null): AnalyticsConsent {
  return value === 'granted' || value === 'denied' ? value : 'unknown';
}

/** Strict opt-in. No event is sent unless consent is explicitly `granted`. */
export function getAnalyticsConsent(): AnalyticsConsent {
  if (memoryConsent === 'granted' || memoryConsent === 'denied') return memoryConsent;
  if (typeof window === 'undefined') return 'unknown';

  try {
    const stored = window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY);
    const consent = normaliseConsent(stored);
    if (consent !== 'unknown') memoryConsent = consent;
    return consent;
  } catch {
    return memoryConsent;
  }
}

export function isAnalyticsConsentGranted(): boolean {
  return getAnalyticsConsent() === 'granted';
}

/** Stores only consent preference—no PII. Withdrawal stops all future events; it doesn't replay anything. */
export function setAnalyticsConsent(consent: AnalyticsConsent): void {
  memoryConsent = consent;
  if (typeof window === 'undefined') return;

  try {
    if (consent === 'unknown') window.localStorage.removeItem(ANALYTICS_CONSENT_STORAGE_KEY);
    else window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, consent);
  } catch {
    /* in-memory consent still applies */
  }
}

export function resetAnalyticsConsentForTests(): void {
  memoryConsent = 'unknown';
}
