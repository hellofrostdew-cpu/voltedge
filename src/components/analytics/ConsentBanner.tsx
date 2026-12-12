'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BarChart3 } from 'lucide-react';
import { getAnalyticsConsent, setAnalyticsConsent, type AnalyticsConsent } from '@/lib/analytics/consent';

/** Fired by the footer "Analytics settings" control to reopen the choice. */
export const ANALYTICS_CONSENT_OPEN_EVENT = 've:analytics-consent-open';

/**
 * Strict opt-in analytics consent.
 *
 * Nothing renders until after mount, so the server and the first client render
 * agree (no hydration mismatch) and no preference is read during SSR. No event
 * is ever sent from here; `setAnalyticsConsent` only stores the preference.
 * Consent is never replayed to earlier events.
 */
export function ConsentBanner() {
  const [ready, setReady] = useState(false);
  const [consent, setConsent] = useState<AnalyticsConsent>('unknown');
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    setConsent(getAnalyticsConsent());
    setReady(true);

    const open = () => setReopened(true);
    window.addEventListener(ANALYTICS_CONSENT_OPEN_EVENT, open);
    return () => window.removeEventListener(ANALYTICS_CONSENT_OPEN_EVENT, open);
  }, []);

  // Avoid a flash of the banner before the stored preference is known.
  if (!ready) return null;
  if (!reopened && consent !== 'unknown') return null;

  function choose(next: Exclude<AnalyticsConsent, 'unknown'>) {
    setAnalyticsConsent(next);
    setConsent(next);
    setReopened(false);
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-7xl px-3 pb-3 sm:px-6 sm:pb-5">
        <section
          aria-label="Analytics consent"
          className="rounded-2xl border border-slate-700/80 bg-[#0B0F17]/95 p-4 shadow-2xl shadow-black/40 backdrop-blur-md sm:p-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <BarChart3 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" />
              <p className="text-xs leading-relaxed text-slate-300">
                We use privacy-first analytics to see which guides and deals are useful. No accounts, no
                profiling, no cross-site tracking. Analytics run only if you allow them.{' '}
                <Link
                  href="/legal/privacy"
                  className="text-sky-300 underline underline-offset-2 hover:text-sky-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  Learn more
                </Link>
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => choose('denied')}
                className="rounded-lg border border-slate-600 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() => choose('granted')}
                className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                Allow analytics
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
