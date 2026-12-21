import type { Metadata } from 'next';
import { getSiteUrl } from '@/lib/site-url';

/**
 * Shared Open Graph defaults for public pages.
 *
 * `public/images/og-default.png` is a 1200×630 branded share card. Pages that
 * define their own `openGraph` block must include the image explicitly because
 * a page-level `openGraph` replaces the root layout's block.
 */
export const SHARE_IMAGE_PATH = '/images/og-default.png';
export const SHARE_IMAGE_WIDTH = 1200;
export const SHARE_IMAGE_HEIGHT = 630;
export const SHARE_IMAGE_ALT = 'VoltEdge — curated GaN chargers and desk gear';

export const SITE_NAME = 'VoltEdge';
export const DEFAULT_OG_TITLE = 'VoltEdge — Curated Tech Deals';
export const DEFAULT_OG_DESCRIPTION =
  'Compare curated GaN chargers, Qi2 MagSafe docks, and workspace gear with checked prices and check dates.';

export const SHARE_IMAGE = {
  url: SHARE_IMAGE_PATH,
  width: SHARE_IMAGE_WIDTH,
  height: SHARE_IMAGE_HEIGHT,
  alt: SHARE_IMAGE_ALT,
};

interface PageOpenGraphInput {
  title: string;
  description: string;
  url?: string;
}

/** Build the standard website Open Graph block with the shared share image. */
export function buildPageOpenGraph({
  title,
  description,
  url,
}: PageOpenGraphInput): NonNullable<Metadata['openGraph']> {
  return {
    type: 'website',
    locale: 'en_US',
    siteName: SITE_NAME,
    title,
    description,
    ...(url ? { url } : {}),
    images: [SHARE_IMAGE],
  };
}

/**
 * Exact root URL with its trailing slash.
 *
 * Next's metadata resolver collapses a root pathname to the bare origin, so
 * the homepage canonical, hreflang and og:url tags are rendered directly to
 * keep `https://voltedge-dy4.pages.dev/` byte-for-byte aligned with the sitemap.
 */
export function getHomeCanonicalUrl(): string {
  return `${getSiteUrl()}/`;
}
