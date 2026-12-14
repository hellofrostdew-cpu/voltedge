import { NextResponse, type NextRequest } from 'next/server';
import { sha256Hex } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';
import { sanitizeAnalyticsEvent, validateAnalyticsEvent } from '@/lib/analytics/track-event';
import { classifyTrafficSource, normalizeCountry } from '@/lib/analytics/attribution';
import { serverDiagnostics } from '@/lib/analytics/server-diagnostic';
import {
  getCloudflareAnalyticsEngineBinding,
  sendCloudflareAnalyticsEngineEvent,
} from '@/lib/analytics/providers/cloudflare-analytics-engine';
import type { AnalyticsEvent, AnalyticsEventName } from '@/lib/analytics/types';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

const MAX_EVENT_BYTES = 16_384;
const DEDUP_TTL_MS = 10 * 60 * 1000;
const DEDUP_MAX = 5_000;
const RATE_WINDOW_MS = 60_000;
const RATE_PER_MINUTE_PER_IP = 240;
const RATE_PER_EVENT_PER_IP = 120;

const seenEventIds = new Map<string, number>();

function reject(status: number, errorCode: string, eventName?: AnalyticsEventName, eventId?: string): NextResponse {
  const safeName = typeof eventName === 'string' ? eventName.slice(0, 80) : undefined;
  const safeId = typeof eventId === 'string' ? eventId.slice(0, 120) : undefined;
  // Logs contain no payload, query, PII, provider response, token, or rendered content.
  console.warn('[analytics] rejected', { errorCode, eventName: safeName, eventId: safeId });
  return NextResponse.json({ error: errorCode }, { status });
}

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(req.url).origin) return false;
    } catch {
      return false;
    }
  }
  return req.headers.get('sec-fetch-site') !== 'cross-site';
}

function claimEventId(eventId: string): boolean {
  const now = Date.now();
  if (seenEventIds.size > DEDUP_MAX) {
    for (const [key, expiresAt] of seenEventIds) {
      if (expiresAt <= now || seenEventIds.size > DEDUP_MAX) seenEventIds.delete(key);
      if (seenEventIds.size <= DEDUP_MAX && expiresAt > now) break;
    }
  }

  const existing = seenEventIds.get(eventId);
  if (existing && existing > now) return false;
  seenEventIds.set(eventId, now + DEDUP_TTL_MS);
  return true;
}

function upstreamUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Reads the coarse edge country from Cloudflare; `undefined` outside the edge. */
async function readEdgeCountry(): Promise<unknown> {
  try {
    // Lazy + optional so ordinary Node/test SSR never requires the CF runtime.
    const cloudflare = (await import('@cloudflare/next-on-pages')) as {
      getOptionalRequestContext?: () => { cf?: { country?: unknown } } | undefined;
    };
    return cloudflare.getOptionalRequestContext?.()?.cf?.country;
  } catch {
    return undefined;
  }
}

async function forwardToProvider(event: AnalyticsEvent): Promise<void> {
  // Native Cloudflare Analytics Engine path. `writeDataPoint` returns
  // immediately; provider errors are caught + counted safely, never shown.
  const analyticsEngine = await getCloudflareAnalyticsEngineBinding();
  if (analyticsEngine) {
    try {
      sendCloudflareAnalyticsEngineEvent(event, analyticsEngine);
      serverDiagnostics.forwarded += 1;
      return;
    } catch {
      serverDiagnostics.providerErrors += 1;
      throw new Error('provider_error');
    }
  }

  // Optional separately verified HTTP collector. This is NOT a claim that an
  // arbitrary URL can ingest Cloudflare Analytics Engine. Native CF Analytics
  // Engine uses the `ANALYTICS` binding above.
  const rawDestination = process.env.ANALYTICS_UPSTREAM_URL?.trim();
  if (!rawDestination) {
    serverDiagnostics.droppedNoProvider += 1;
    return;
  }

  const destination = upstreamUrl(rawDestination);
  if (!destination) {
    serverDiagnostics.providerErrors += 1;
    throw new Error('provider_error');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3_000);
  const token = process.env.ANALYTICS_UPSTREAM_TOKEN?.trim();

  try {
    const response = await fetch(destination, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(event),
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) throw new Error('upstream_rejected');
    serverDiagnostics.forwarded += 1;
  } catch {
    serverDiagnostics.providerErrors += 1;
    throw new Error('provider_error');
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  serverDiagnostics.received += 1;

  // Strict opt-in is checked by rendered provider; reject forged/missing consent server-side.
  if (req.headers.get('x-voltedge-analytics-consent') !== 'granted') {
    serverDiagnostics.rejectedConsent += 1;
    return reject(403, 'consent_denied');
  }

  if (!sameOrigin(req)) {
    serverDiagnostics.rejectedOrigin += 1;
    return reject(403, 'origin_rejected');
  }

  const contentType = req.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    serverDiagnostics.rejectedInvalid += 1;
    return reject(415, 'invalid_content_type');
  }

  const declaredLength = Number(req.headers.get('content-length') ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_EVENT_BYTES) {
    serverDiagnostics.rejectedPayloadSize += 1;
    return reject(413, 'payload_too_large');
  }

  let raw = '';
  try {
    raw = await req.text();
  } catch {
    serverDiagnostics.rejectedInvalid += 1;
    return reject(400, 'invalid_body');
  }

  if (new TextEncoder().encode(raw).byteLength > MAX_EVENT_BYTES) {
    serverDiagnostics.rejectedPayloadSize += 1;
    return reject(413, 'payload_too_large');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    serverDiagnostics.rejectedInvalid += 1;
    return reject(400, 'invalid_json');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    serverDiagnostics.rejectedInvalid += 1;
    return reject(400, 'invalid_event');
  }

  const candidate = parsed as AnalyticsEvent;
  if (!validateAnalyticsEvent(candidate, false)) {
    serverDiagnostics.rejectedInvalid += 1;
    return reject(400, 'invalid_event', candidate.eventName, candidate.eventId);
  }

  // Rate limit only valid eventNames; key is hashed transiently; no PII is persisted.
  const ipHash = await sha256Hex(getClientIp(req));
  const globalLimit = checkRateLimit(`analytics:${ipHash}`, RATE_PER_MINUTE_PER_IP, RATE_WINDOW_MS);
  const eventLimit = checkRateLimit(
    `analytics:${ipHash}:${candidate.eventName}`,
    RATE_PER_EVENT_PER_IP,
    RATE_WINDOW_MS
  );
  if (!globalLimit.allowed || !eventLimit.allowed) {
    serverDiagnostics.rejectedRateLimited += 1;
    return reject(429, 'rate_limited', candidate.eventName, candidate.eventId);
  }

  if (!claimEventId(candidate.eventId)) {
    serverDiagnostics.rejectedDuplicate += 1;
    return reject(409, 'duplicate_event', candidate.eventName, candidate.eventId);
  }

  // Validate first, then re-sanitize, then re-validate. Client sanitization isn’t trusted.
  const safeEvent = sanitizeAnalyticsEvent(candidate);
  if (!validateAnalyticsEvent(safeEvent)) {
    serverDiagnostics.rejectedInvalid += 1;
    return reject(400, 'invalid_sanitized_event', candidate.eventName, candidate.eventId);
  }

  // Server-only attribution. The client-supplied `attribution` (if any) is
  // replaced wholesale, so a forged country/source can never be stored. Country
  // comes from the Cloudflare edge (`request.cf.country`), never the browser or
  // the ingest Worker.
  const edgeCountry = await readEdgeCountry();

  let siteHost: string | undefined;
  try {
    siteHost = new URL(req.url).hostname;
  } catch {
    siteHost = undefined;
  }

  const attributed: AnalyticsEvent = {
    ...safeEvent,
    attribution: {
      country: normalizeCountry(edgeCountry),
      trafficSource: classifyTrafficSource({
        referrerHost: safeEvent.page.referrerHost,
        utmSource: safeEvent.source?.utmSource,
        siteHost,
      }),
    },
  };
  if (!validateAnalyticsEvent(attributed)) {
    serverDiagnostics.rejectedInvalid += 1;
    return reject(400, 'invalid_sanitized_event', candidate.eventName, candidate.eventId);
  }

  // `validated` counts fully validated + accepted; `forwarded` increments
  // separately only on upstream acceptance. No production event is generated here.
  serverDiagnostics.validated += 1;

  try {
    await forwardToProvider(attributed);
  } catch {
    // `forwardToProvider` already records a safe `providerErrors` diagnostic.
    // Event response remains safe; no raw provider error is echoed.
    return reject(503, 'provider_unavailable', attributed.eventName, attributed.eventId);
  }

  return new NextResponse(null, { status: 204 });
}
