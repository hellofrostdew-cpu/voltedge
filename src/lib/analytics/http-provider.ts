import { isAnalyticsConsentGranted } from './consent';
import { setAnalyticsProvider, type AnalyticsProvider } from './provider';
import { sanitizeAnalyticsEvent, validateAnalyticsEvent } from './track-event';
import type { AnalyticsEvent } from './types';

/** Same-origin HTTP adapter. Events aren’t sent unless strict opt-in consent is granted. */
export function createHttpAnalyticsProvider(endpoint = '/api/analytics'): AnalyticsProvider {
  if (!endpoint.startsWith('/') || endpoint.startsWith('//')) {
    throw new Error('Analytics endpoint must be a same-origin absolute path.');
  }

  return {
    name: 'http-analytics',
    async send(event: AnalyticsEvent): Promise<void> {
      if (typeof window === 'undefined') return;
      if (!isAnalyticsConsentGranted()) return;
      if (!validateAnalyticsEvent(event)) return;

      const safeEvent = sanitizeAnalyticsEvent(event);
      if (!validateAnalyticsEvent(safeEvent)) return;

      // Fire-and-forget + no retry. Retrying would risk duplicate delivery.
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-VoltEdge-Analytics-Consent': 'granted',
        },
        body: JSON.stringify(safeEvent),
        credentials: 'same-origin',
        keepalive: true,
      });

      if (!response.ok) throw new Error('Analytics event was not accepted.');
    },
  };
}

/** Explicitly activate provider; never called automatically. Consent is checked per event. */
export function activateHttpAnalytics(endpoint = '/api/analytics'): AnalyticsProvider {
  const provider = createHttpAnalyticsProvider(endpoint);
  setAnalyticsProvider(provider);
  return provider;
}

export type { AnalyticsEvent };
