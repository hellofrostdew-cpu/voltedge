/**
 * Tiny in-memory login throttle.
 *
 * Per-process only — good enough to stop password guessing against a local or
 * single-instance deployment. A multi-instance production deployment should
 * move this to Redis/Upstash.
 */

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

interface Entry {
  count: number;
  resetAt: number;
}

const attempts = new Map<string, Entry>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkLoginRateLimit(key: string): RateLimitResult {
  const now = Date.now();
  if (attempts.size > 1000) pruneRateLimitEntries();
  const entry = attempts.get(key);

  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, remaining: MAX_ATTEMPTS - 1, retryAfterSeconds: 0 };
  }

  entry.count += 1;
  if (entry.count > MAX_ATTEMPTS) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000),
    };
  }

  return { allowed: true, remaining: MAX_ATTEMPTS - entry.count, retryAfterSeconds: 0 };
}

export function resetLoginRateLimit(key: string): void {
  attempts.delete(key);
}

/* ------------------------- generic action limiter ------------------------- */

const actions = new Map<string, Entry>();

/**
 * Per-process throttle for other admin actions (e.g. the product importer).
 * Same trade-off as the login limiter: single instance only.
 */
export function checkRateLimit(
  key: string,
  max = 10,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  if (actions.size > 1000) pruneActionRateLimits();
  const entry = actions.get(key);

  if (!entry || entry.resetAt <= now) {
    actions.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: max - 1, retryAfterSeconds: 0 };
  }

  entry.count += 1;
  if (entry.count > max) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000),
    };
  }

  return { allowed: true, remaining: max - entry.count, retryAfterSeconds: 0 };
}

export function pruneActionRateLimits(): void {
  const now = Date.now();
  for (const [key, entry] of actions) {
    if (entry.resetAt <= now) actions.delete(key);
  }
}

/** Housekeeping so the map cannot grow unbounded. */
export function pruneRateLimitEntries(): void {
  const now = Date.now();
  for (const [key, entry] of attempts) {
    if (entry.resetAt <= now) attempts.delete(key);
  }
}
