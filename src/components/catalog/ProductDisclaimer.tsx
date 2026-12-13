'use client';

import React from 'react';
import { useAffiliateDisclosureText } from '@/components/providers/SiteConfigProvider';
import { cn } from '@/lib/utils';

/**
 * Affiliate/FTC notice rendered once below product lists and offer tables.
 * The copy is editable in /admin/content; an empty string hides it entirely.
 */
export function ProductDisclaimer({ className }: { className?: string }) {
  const text = useAffiliateDisclosureText();

  if (!text.trim()) return null;

  return (
    <p
      className={cn(
        'mx-auto mt-2 mb-8 max-w-4xl border-t border-white/10 pt-4 text-xs leading-relaxed text-gray-400',
        className
      )}
    >
      {text}
    </p>
  );
}
