import type { NextRequest } from 'next/server';

/**
 * Resolves the caller IP, preferring headers that Cloudflare sets itself.
 *
 * `x-forwarded-for` is client-controlled unless a trusted proxy overwrites it,
 * so it is the last resort. On Cloudflare Pages `cf-connecting-ip` is the
 * authoritative value.
 */
export function getClientIp(req: NextRequest): string {
  const cf = req.headers.get('cf-connecting-ip')?.trim();
  if (cf) return cf;

  const real = req.headers.get('x-real-ip')?.trim();
  if (real) return real;

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  return 'unknown';
}
