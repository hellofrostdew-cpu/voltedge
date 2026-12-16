'use client';

import React from 'react';
import { useAffiliateDisclosureText } from '@/components/providers/SiteConfigProvider';
import { cn } from '@/lib/utils';

/**
 * Affiliate/FTC notice rendered once below product lists and offer tables.
 * The copy is editable in /admin/content; blanks fall back to compiled legal text
 * and blank values are rejected by schema validation, so the notice never disappears.
 */
export function ProductDisclaimer({ className }: { className?: string }) {
  const text = useAffiliateDisclosureText();

  return (
    <p
      className={cn(
        'mx-auto my-2 max-w-4xl border-t border-white/10 pt-2 text-xs leading-relaxed text-gray-400',
        className
      )}
    >
      {text}
    </p>
  );
}
