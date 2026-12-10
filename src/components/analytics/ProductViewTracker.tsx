'use client';

import { useEffect } from 'react';
import { trackEventOnce, type ProductViewPayload } from '@/lib/analytics';

/** Client-side product view, deduped per product per browser session. */
export function ProductViewTracker(payload: ProductViewPayload) {
  useEffect(() => {
    trackEventOnce(`product_view_${payload.productSlug}`, 'product_view', payload, {
      sourceProductSlug: payload.productSlug,
      sourcePageType: 'product',
      sourcePlacement: 'product-view',
    });
  }, [payload]);

  return null;
}
