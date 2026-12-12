'use client';

import { useEffect } from 'react';
import { trackEventOnce } from '@/lib/analytics';

/**
 * Counts a read once per browser session. Fire-and-forget: a failure (or a
 * read-only filesystem) must never affect the article itself.
 *
 * Also emits the `guide_view` analytics event with the same once-per-session
 * semantics. Consent is enforced inside `trackEventOnce`; nothing is replayed
 * when consent is granted later.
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

    trackEventOnce(`guide_view_${slug}`, 'guide_view', { guideSlug: slug }, {
      sourcePageType: 'guide',
      sourcePlacement: 'guide-view',
    });
  }, [slug]);

  return null;
}
