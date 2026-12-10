import type { AnalyticsEvent } from './types';

/** Provider interface; implementations can target Cloudflare, Awin exports, or an internal sink. */
export interface AnalyticsProvider {
  name: string;
  send(event: AnalyticsEvent): void | Promise<void>;
}

/** Safe default. No rendering, clicking, SSR, or client code can fail because tracking is unset. */
export const NOOP_ANALYTICS_PROVIDER: AnalyticsProvider = {
  name: 'noop',
  send: () => undefined,
};

let activeProvider: AnalyticsProvider = NOOP_ANALYTICS_PROVIDER;

export function setAnalyticsProvider(provider: AnalyticsProvider | null): void {
  activeProvider = provider ?? NOOP_ANALYTICS_PROVIDER;
}

export function getAnalyticsProvider(): AnalyticsProvider {
  return activeProvider;
}

export function resetAnalyticsProvider(): void {
  activeProvider = NOOP_ANALYTICS_PROVIDER;
}
