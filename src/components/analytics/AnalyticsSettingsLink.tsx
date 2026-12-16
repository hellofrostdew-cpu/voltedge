'use client';

import { ANALYTICS_CONSENT_OPEN_EVENT } from './ConsentBanner';

/**
 * Lets a visitor review or withdraw their analytics choice at any time.
 * Withdrawal only affects future events; nothing is replayed or backfilled.
 */
export function AnalyticsSettingsLink({ label = 'Analytics settings' }: { label?: string } = {}) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(ANALYTICS_CONSENT_OPEN_EVENT))}
      className="text-left transition hover:text-sky-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
    >
      {label}
    </button>
  );
}
