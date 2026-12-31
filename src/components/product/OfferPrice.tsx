import React from 'react';
import type { StoreOffer } from '@/types/product';
import { getCompareAtDiscount } from '@/lib/pricing';
import { cn, formatPrice } from '@/lib/utils';

export interface OfferPriceProps {
  offer: Pick<StoreOffer, 'price' | 'compareAtPrice'>;
  priceClassName?: string;
  compareAtClassName?: string;
  saveClassName?: string;
  groupClassName?: string;
}

/**
 * Listed price with an optional compare-at strike-through and calculated saving.
 * Without a valid explicit compare-at price, markup is identical to a lone price.
 */
export function OfferPrice({
  offer,
  priceClassName,
  compareAtClassName,
  saveClassName,
  groupClassName,
}: OfferPriceProps) {
  const discount = getCompareAtDiscount(offer);
  if (!discount) {
    return <span className={priceClassName}>{formatPrice(offer.price)}</span>;
  }

  return (
    <span className={cn('inline-flex flex-wrap items-baseline gap-x-2 gap-y-1', groupClassName)}>
      <del
        className={cn('line-through', compareAtClassName)}
        aria-label={`Compare-at price ${formatPrice(discount.compareAtPrice)}`}
      >
        {formatPrice(discount.compareAtPrice)}
      </del>
      <span className={priceClassName}>{formatPrice(offer.price)}</span>
      <span className={saveClassName}>Save {discount.percent}%</span>
    </span>
  );
}
