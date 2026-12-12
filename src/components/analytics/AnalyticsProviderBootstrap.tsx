'use client';

import { activateHttpAnalytics } from '@/lib/analytics';

// Activated at module scope so it runs when the client chunk loads, before any
// hydration effect can emit an event. Safe on the server: the guard keeps the
// provider untouched during SSR. No network happens here; consent is still
// checked per event inside the provider.
if (typeof window !== 'undefined') {
  activateHttpAnalytics('/api/analytics');
}

export function AnalyticsProviderBootstrap() {
  return null;
}
