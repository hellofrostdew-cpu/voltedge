import { sanitizeAnalyticsEvent, validateAnalyticsEvent } from '../../../src/lib/analytics/track-event';
import {
  sendCloudflareAnalyticsEngineEvent,
  type AnalyticsEngineBinding,
} from '../../../src/lib/analytics/providers/cloudflare-analytics-engine-schema';
import type { AnalyticsEvent } from '../../../src/lib/analytics/types';

/**
 * Isolated test-only collector.
 *
 * The Pages Function already validates + sanitizes, but this boundary is not
 * trusted: size, auth, schema, sanitization, PII and allowlists are re-checked
 * here. Only a stable Analytics Engine data point is written. No retry, no
 * payload echo, no raw provider error, no rendered content.
 */
const MAX_EVENT_BYTES = 16_384;

export interface Env {
  ANALYTICS: AnalyticsEngineBinding;
  ANALYTICS_INGEST_TOKEN: string;
}

function reject(status: number, errorCode: string): Response {
  // Safe response + safe logs: no payload, query, PII, token, or provider text.
  console.warn('[analytics-ingest] rejected', { errorCode });
  return new Response(JSON.stringify({ error: errorCode }), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function accepted(): Response {
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

/** Best-effort non-short-circuit compare. Authorization still depends on a strong random secret over HTTPS. */
function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

function isAuthorized(request: Request, env: Env): boolean {
  const expectedToken = env.ANALYTICS_INGEST_TOKEN?.trim();
  // Fail closed: an unset/empty secret rejects every event.
  if (!expectedToken) return false;
  const authorization = request.headers.get('authorization') ?? '';
  return constantTimeEqual(authorization, `Bearer ${expectedToken}`);
}

function hasAnalyticsBinding(env: Env): boolean {
  return Boolean(env.ANALYTICS) && typeof env.ANALYTICS.writeDataPoint === 'function';
}

async function handleIngest(request: Request, env: Env): Promise<Response> {
  if (!isAuthorized(request, env)) return reject(403, 'forbidden');

  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    return reject(415, 'invalid_content_type');
  }

  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_EVENT_BYTES) {
    return reject(413, 'payload_too_large');
  }

  let raw = '';
  try {
    raw = await request.text();
  } catch {
    return reject(400, 'invalid_body');
  }
  if (byteLength(raw) > MAX_EVENT_BYTES) return reject(413, 'payload_too_large');

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return reject(400, 'invalid_json');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return reject(400, 'invalid_event');
  }

  const candidate = parsed as AnalyticsEvent;
  // TEMPORARY COMPATIBILITY: during the schema v1 → v2 transition this Worker
  // accepts both v1 and v2 so old Pages deployments/browser tabs never lose
  // events. v1 rows keep their original mapping (`double1 = 1`, blob3 eventTime,
  // blob6 pageCurrency); v2 rows use `double1 = 2`, blob3 trafficSource, blob6
  // country. Tighten to v2-only after 24–48 hours of clean v2 traffic.
  // Key-level PII + allowlisted shape first; value-level PII is re-checked on the sanitized event.
  const validationOptions = { allowLegacySchema: true };
  if (!validateAnalyticsEvent(candidate, false, validationOptions)) return reject(400, 'invalid_event');

  const safeEvent = sanitizeAnalyticsEvent(candidate);
  if (!validateAnalyticsEvent(safeEvent, true, validationOptions)) {
    return reject(400, 'invalid_sanitized_event');
  }

  if (!hasAnalyticsBinding(env)) return reject(503, 'provider_not_configured');

  try {
    // Re-sanitizes, re-validates, maps the stable 20/14/1 schema, writes once.
    // No retry: a second write could duplicate `eventId`.
    sendCloudflareAnalyticsEngineEvent(safeEvent, env.ANALYTICS, validationOptions);
    return accepted();
  } catch {
    return reject(503, 'provider_unavailable');
  }
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Liveness only; never writes to Analytics Engine.
    if (request.method === 'GET' && url.pathname === '/health') {
      return new Response('ok', { status: 200, headers: { 'Cache-Control': 'no-store' } });
    }

    if (request.method !== 'POST') return reject(405, 'method_not_allowed');
    if (url.pathname !== '/ingest') return reject(404, 'not_found');
    // Reject query strings outright; fragments never reach the server.
    if (url.search) return reject(400, 'invalid_url');

    return handleIngest(request, env);
  },
};

export default worker;
