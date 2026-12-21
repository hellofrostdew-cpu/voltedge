import React from 'react';
import { getHomeCanonicalUrl } from '@/lib/seo';

/**
 * Root URL tags that must keep their trailing slash.
 *
 * Next's metadata resolver converts a `/` canonical or `og:url` to the bare
 * origin. Rendering the tags directly preserves the sitemap's
 * `https://voltedge-dy4.pages.dev/` form exactly.
 */
export function HomeRootUrlTags() {
  const url = getHomeCanonicalUrl();

  return (
    <>
      <link rel="canonical" href={url} />
      <link rel="alternate" hrefLang="en" href={url} />
      <meta property="og:url" content={url} />
    </>
  );
}
