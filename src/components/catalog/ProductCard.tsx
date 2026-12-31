'use client';

import React from 'react';
import Link from 'next/link';
import { ExternalLink, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { Product } from '@/types/product';
import { getLowestInStockOffer } from '@/lib/pricing';
import { resolveOfferTrackingUrl } from '@/lib/affiliate';
import { AffiliateLink } from '@/components/ui/AffiliateLink';
import { SafeImage } from '@/components/ui/SafeImage';
import { OfferPrice } from '@/components/product/OfferPrice';
import { ProductPrice } from '@/components/product/ProductPrice';
import { RatingStars } from '@/components/ui/RatingStars';
import { SpecBadge } from '@/components/ui/SpecBadge';
import { Badge } from '@/components/ui/Badge';
import { useSiteCopy } from '@/components/providers/SiteConfigProvider';
import {
  buildAffiliateClickPayload,
  trackEvent,
  type AnalyticsSourcePageType,
} from '@/lib/analytics';

interface ProductCardProps {
  product: Product;
  /** Attribution surface for the Awin clickref: card, guide, etc. */
  placement?: string;
  sourceGuideSlug?: string;
  sourceProductSlug?: string;
}

export function ProductCard({
  product,
  placement = 'card',
  sourceGuideSlug,
  sourceProductSlug,
}: ProductCardProps) {
  const copy = useSiteCopy().productCard;
  const bestOffer = getLowestInStockOffer(product);
  const unpricedOffer =
    product.offers.find(
      (offer) => offer && offer.inStock && !(Number.isFinite(offer.price) && offer.price > 0)
    ) ??
    product.offers.find(
      (offer) => offer && !(Number.isFinite(offer.price) && offer.price > 0)
    ) ??
    null;
  const displayOffer = bestOffer ?? unpricedOffer;
  const displayOfferHasPrice = Boolean(
    displayOffer && Number.isFinite(displayOffer.price) && displayOffer.price > 0
  );
  const trackingUrl = displayOffer ? resolveOfferTrackingUrl(displayOffer, product.slug, placement) : null;
  const highlightedSpecs = product.specs.filter((s) => s.highlight).slice(0, 3);
  const sourcePageType: AnalyticsSourcePageType = placement === 'guide' ? 'guide' : placement === 'card' ? 'catalog' : 'other';
  const affiliateClick = displayOffer
    ? buildAffiliateClickPayload(product, displayOffer, placement, {
        sourceGuideSlug,
        sourceProductSlug,
        sourcePageType,
      })
    : null;

  function trackCtaClick(ctaName: string, destinationPath: string): void {
    trackEvent(
      'cta_click',
      { ctaName, ctaLocation: 'ProductCard', destinationPath, sourceProductSlug: product.slug, sourceGuideSlug },
      { sourceProductSlug: product.slug, sourceGuideSlug, sourcePageType }
    );
  }

  return (
    <div className="group relative flex flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-900/60 backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:border-sky-400/50 hover:shadow-electric-glow overflow-hidden">
      <div>
        {/* Product Image Container */}
        <Link href={`/catalog/${product.slug}`} className="relative block h-52 w-full overflow-hidden bg-slate-950">
          <SafeImage
            src={product.images[0]}
            alt={product.name}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 25vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent" />

          {/* Top Floating Badges */}
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            {product.bestseller && <Badge variant="electric">{copy.bestsellerLabel}</Badge>}
          </div>

          {/* Brand & Rating Overlay */}
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
            {product.brand && (
              <span className="rounded bg-slate-950/80 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-400 border border-slate-800">
                {product.brand}
              </span>
            )}
            {product.rating > 0 && (
              <RatingStars rating={product.rating} reviewCount={product.reviewCount} />
            )}
          </div>
        </Link>

        {/* Body Content */}
        <div className="p-4">
          <Link href={`/catalog/${product.slug}`}>
            <h3 className="text-base font-bold text-slate-100 line-clamp-2 group-hover:text-sky-400 transition-colors">
              {product.name}
            </h3>
          </Link>
          <p className="mt-1.5 text-xs text-slate-400 line-clamp-2 leading-relaxed">
            {product.shortDescription}
          </p>

          {/* Highlighted Spec Micro-Badges */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {highlightedSpecs.map((spec) => (
              <SpecBadge key={spec.label} value={spec.value} highlight />
            ))}
          </div>
        </div>
      </div>

      {/* Footer Pricing & Dual CTAs */}
      <div className="border-t border-slate-800/80 bg-slate-950/50 p-4 pt-3">
        <div className="flex items-baseline justify-between mb-3">
          <div>
            {displayOffer && !displayOfferHasPrice ? (
              <span className="text-sm font-bold text-sky-300">Check price at the store</span>
            ) : (
              <>
                <span className="text-xs text-slate-400 block">{displayOffer ? copy.priceCheckedLabel : copy.noOfferLabel}</span>
                <div className="flex items-baseline gap-2">
                  {displayOffer ? (
                    <OfferPrice
                      offer={displayOffer}
                      priceClassName="text-xl font-extrabold text-white"
                      compareAtClassName="text-xs font-medium text-slate-500"
                      saveClassName="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300"
                    />
                  ) : (
                    <span className="text-xl font-extrabold text-white">—</span>
                  )}
                </div>
                {displayOffer ? (
                  <ProductPrice
                    storeName={displayOffer.storeName}
                    priceCheckedAt={product.priceCheckedAt}
                    className="mt-1"
                  />
                ) : null}
              </>
            )}
          </div>
          {displayOffer ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
              <CheckCircle2 className="h-3 w-3" /> {displayOffer.storeName.split(' ')[0]}
            </span>
          ) : (
            <span className="text-[11px] font-medium text-slate-400">{copy.checkMerchantLabel}</span>
          )}
        </div>

        <div className="grid grid-cols-5 gap-2">
          {displayOffer && trackingUrl ? (
            <AffiliateLink
              href={trackingUrl}
              analytics={affiliateClick ?? undefined}
              className="col-span-3 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 py-2.5 px-3 text-xs font-bold text-slate-950 hover:brightness-110 shadow-sm"
            >
              {copy.checkPriceLabel} <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
            </AffiliateLink>
          ) : (
            <Link
              href={`/catalog/${product.slug}`}
              onClick={() => trackCtaClick('Check availability', `/catalog/${product.slug}`)}
              className="col-span-3 inline-flex items-center justify-center rounded-xl bg-slate-800/70 py-2.5 px-3 text-xs font-bold text-slate-200 hover:border-sky-400/50 hover:text-white transition"
            >
              {copy.checkAvailabilityLabel}
            </Link>
          )}
          <Link
            href={`/catalog/${product.slug}`}
            onClick={() => trackCtaClick('Specs', `/catalog/${product.slug}`)}
            className="col-span-2 inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800/70 py-2.5 px-2 text-xs font-semibold text-slate-200 hover:border-sky-400/50 hover:text-white transition"
          >
            {copy.specsLabel} <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
