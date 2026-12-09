import { StoreError } from './errors';

/**
 * Supabase (PostgREST) persistence layer.
 *
 * Replaces the old filesystem JSON store. Every helper talks to Supabase over
 * HTTPS with the service_role key, so these functions only run on the server
 * (Route Handlers, Server Components, Server Actions).
 *
 * Design notes:
 *  - No SDK dependency: PostgREST is a plain REST API, and a ~40-line client
 *    keeps the Cloudflare Worker bundle small.
 *  - URL + key are read lazily so a missing configuration produces a clear
 *    StoreError at request time instead of crashing at import time.
 *  - `cache: 'no-store'` everywhere: admin writes must be visible immediately.
 *  - Errors surface the upstream message/status but never the API key.
 */

/** Table names are centralised so a typo fails in one place, not ten. */
export const TABLES = {
  products: 'products',
  siteConfig: 'site_config',
  guides: 'guides',
  guideViews: 'guide_views',
} as const;

export type TableName = (typeof TABLES)[keyof typeof TABLES];

/** Row shape currently used by callers; kept loose until each store maps it. */
export type Row = Record<string, unknown>;

const REQUEST_TIMEOUT_MS = 10_000;
const WRITE_PROBE_SLUG = '__store_write_probe__';

interface SupabaseConfig {
  url: string;
  key: string;
}

function readConfig(): SupabaseConfig {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key) {
    throw new StoreError(
      'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for this environment.',
      503
    );
  }

  if (!/^https:\/\/[^\s]+$/i.test(url)) {
    throw new StoreError('SUPABASE_URL must be an https:// URL.', 503);
  }

  return { url, key };
}

/** Lets the admin UI say "not configured" without triggering a request. */
export function isSupabaseConfigured(): boolean {
  try {
    readConfig();
    return true;
  } catch {
    return false;
  }
}

async function toStoreError(response: Response): Promise<StoreError> {
  const raw = await response.text().catch(() => '');
  let detail = raw.slice(0, 500);

  try {
    const parsed = JSON.parse(raw) as {
      message?: string;
      details?: string;
      hint?: string;
      code?: string;
    };
    detail = [parsed.message, parsed.details, parsed.hint, parsed.code && `code ${parsed.code}`]
      .filter(Boolean)
      .join(' — ');
  } catch {
    /* non-JSON error body: keep the raw text */
  }

  // 401/403 mean the key is missing/wrong/revoked, which is a deploy problem,
  // not a bad user request.
  const status = response.status === 401 || response.status === 403 ? 503 : 502;
  const suffix = detail ? `: ${detail}` : '';
  return new StoreError(`Supabase request failed (${response.status})${suffix}`, status);
}

async function request(path: string, init: RequestInit): Promise<Response> {
  const { url, key } = readConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${url}/rest/v1/${path}`, {
      ...init,
      cache: 'no-store',
      signal: controller.signal,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });

    if (!response.ok) throw await toStoreError(response);
    return response;
  } catch (error) {
    if (error instanceof StoreError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new StoreError('Supabase request timed out.', 504);
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new StoreError(`Could not reach Supabase: ${message}`, 502);
  } finally {
    clearTimeout(timer);
  }
}

function filterQuery(filters: Record<string, string> = {}): string {
  const params = new URLSearchParams();
  for (const [column, expression] of Object.entries(filters)) {
    params.set(column, expression);
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

export interface SelectOptions {
  /** Columns to return; defaults to `*`. */
  select?: string;
  /** Raw PostgREST filters, e.g. `{ visible: 'eq.true' }`. */
  filters?: Record<string, string>;
  /** Raw order clause, e.g. `created_at.desc`. */
  order?: string;
  limit?: number;
}

/** Reads rows from a table. Never throws for an empty table. */
export async function selectRows<T = Row>(
  table: TableName,
  options: SelectOptions = {}
): Promise<T[]> {
  const params = new URLSearchParams();
  params.set('select', options.select ?? '*');
  for (const [column, expression] of Object.entries(options.filters ?? {})) {
    params.set(column, expression);
  }
  if (options.order) params.set('order', options.order);
  if (options.limit !== undefined) params.set('limit', String(options.limit));

  const response = await request(`${table}?${params.toString()}`, { method: 'GET' });
  return (await response.json()) as T[];
}

/**
 * Inserts rows, merging on conflict when `onConflict` is provided.
 * `onConflict` must be a primary key or unique constraint, e.g. `id`.
 */
export async function upsertRows(
  table: TableName,
  rows: readonly Row[],
  onConflict?: string
): Promise<void> {
  if (rows.length === 0) return;

  const query = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : '';
  await request(`${table}${query}`, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows),
  });
}

/**
 * Deletes matching rows. An empty filter set deletes the whole table, which is
 * only allowed when the caller passes `{ allowAll: true }` to make the intent
 * explicit.
 */
export async function deleteRows(
  table: TableName,
  filters: Record<string, string> = {},
  options: { allowAll?: boolean } = {}
): Promise<void> {
  if (Object.keys(filters).length === 0 && !options.allowAll) {
    throw new StoreError('Refusing to delete every row without allowAll.', 500);
  }

  await request(`${table}${filterQuery(filters)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  });
}

/**
 * Verifies that Supabase is reachable and that the key may write.
 *
 * Uses a reserved row in `guide_views` so a read-only key fails here instead of
 * during an admin save. The probe row is removed again immediately. A successful
 * probe is memoised briefly so navigating the admin does not write on every
 * single render.
 */
const WRITABLE_TTL_MS = 60_000;
let writableUntil = 0;

export async function assertWritable(): Promise<void> {
  if (Date.now() < writableUntil) return;

  try {
    await upsertRows(
      TABLES.guideViews,
      [{ guide_slug: WRITE_PROBE_SLUG, views: 0 }],
      'guide_slug'
    );
    await deleteRows(TABLES.guideViews, { guide_slug: `eq.${WRITE_PROBE_SLUG}` });
    writableUntil = Date.now() + WRITABLE_TTL_MS;
  } catch (error) {
    writableUntil = 0;
    const message = error instanceof Error ? error.message : String(error);
    throw new StoreError(`The Supabase store is not writable: ${message}`, 503);
  }
}
