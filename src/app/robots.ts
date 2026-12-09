import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/site-url';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const base = getSiteUrl();
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/api'],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
