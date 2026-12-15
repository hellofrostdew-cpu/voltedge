import React from 'react';
import { formatPriceCheckedDate } from '@/lib/products/utils';
import { cn } from '@/lib/utils';

export interface ProductPriceProps {
  /** Store whose price was verified. */
  storeName?: string;
  /** ISO timestamp or calendar date from the product record. */
  priceCheckedAt?: string;
  className?: string;
}

/** Small price-provenance line shown directly beneath a product price. */
export function ProductPrice({ storeName, priceCheckedAt, className }: ProductPriceProps) {
  const checked = formatPriceCheckedDate(priceCheckedAt);
  if (!checked) return null;

  return (
    <p className={cn('text-[11px] leading-snug text-slate-500', className)}>
      {storeName ? `· ${storeName} · checked ${checked}` : `· checked ${checked}`}
    </p>
  );
}
