import type { AnalyticsProvider } from '../provider';
import type { AnalyticsEvent } from '../types';
import {
  sendCloudflareAnalyticsEngineEvent,
  type AnalyticsEngineBinding,
} from './cloudflare-analytics-engine-schema';

// Re-exported so existing imports keep working; the pure schema lives separately
// to keep the isolated ingest Worker free of Cloudflare Pages runtime imports.
export type { AnalyticsEngineBinding, AnalyticsEngineDataPoint } from './cloudflare-analytics-engine-schema';
export {
  CLOUDFLARE_ANALYTICS_ENGINE_BLOBS,
  CLOUDFLARE_ANALYTICS_ENGINE_DOUBLES,
  mapCloudflareAnalyticsEngineEvent,
  sendCloudflareAnalyticsEngineEvent,
} from './cloudflare-analytics-engine-schema';

export async function getCloudflareAnalyticsEngineBinding(): Promise<AnalyticsEngineBinding | null> {
  try {
    // Lazy + optional: ordinary Next/Node SSR and tests don't require Cloudflare.
    const cloudflare = (await import('@cloudflare/next-on-pages')) as {
      getOptionalRequestContext?: () => { env?: unknown } | undefined;
    };
    const requestContext = cloudflare.getOptionalRequestContext?.();
    const env = requestContext?.env as unknown as Record<string, unknown> | undefined;
    if (!env) return null;

    // An explicitly selected test binding must never silently fall back to
    // `ANALYTICS`, which could be a production dataset on the same account.
    const bindingName = process.env.ANALYTICS_ENGINE_BINDING?.trim() || 'ANALYTICS';
    const candidate = env[bindingName];
    if (!candidate || typeof candidate !== 'object') return null;

    const writeDataPoint = (candidate as AnalyticsEngineBinding).writeDataPoint;
    return typeof writeDataPoint === 'function' ? (candidate as AnalyticsEngineBinding) : null;
  } catch {
    return null;
  }
}

export type AnalyticsEngineBindingGetter = () =>
  | AnalyticsEngineBinding
  | null
  | Promise<AnalyticsEngineBinding | null>;

/** Server-side provider adapter. Not rendered; no external HTTP token required. */
export function createCloudflareAnalyticsEngineProvider(
  getBinding: AnalyticsEngineBindingGetter = getCloudflareAnalyticsEngineBinding
): AnalyticsProvider {
  return {
    name: 'cloudflare-analytics-engine',
    async send(event: AnalyticsEvent): Promise<void> {
      const binding = await getBinding();
      if (!binding) throw new Error('provider_not_configured');
      sendCloudflareAnalyticsEngineEvent(event, binding);
    },
  };
}
