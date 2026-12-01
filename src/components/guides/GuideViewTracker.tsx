'use client';

import { useEffect } from 'react';

/**
 * Counts a read once per browser session. Fire-and-forget: a failure (or a
 * read-only filesystem) must never affect the article itself.
 */
export function GuideViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    const key = `ve_viewed_${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      // private mode — count anyway
    }

    fetch(`/api/guides/${encodeURIComponent(slug)}/view`, {
      method: 'POST',
      keepalive: true,
    }).catch(() => undefined);
  }, [slug]);

  return null;
}
