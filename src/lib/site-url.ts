/**
 * Canonical site origin for metadata, sitemap and robots.
 *
 * `NEXT_PUBLIC_SITE_URL` may be configured with or without a scheme; we
 * normalise both forms and strip a trailing slash so joins are predictable.
 */
export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return 'https://voltedge-dy4.pages.dev';

  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withScheme.replace(/\/+$/, '');
}
