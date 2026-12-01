'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Flame, ArrowUpRight } from 'lucide-react';
import type { AnnouncementConfig } from '@/types/site-config';
import type { Product } from '@/types/product';
import { getLowestPriceOffer } from '@/lib/pricing';
import { calculateDiscountPercentage } from '@/lib/utils';

interface AnnouncementBarProps {
  config: AnnouncementConfig;
  products?: Product[];
}

export function AnnouncementBar({ config, products = [] }: AnnouncementBarProps) {
  if (config?.visible === false) return null;

  const deals = products.length > 0
    ? products.map((product) => {
        const bestOffer = getLowestPriceOffer(product);
        const discount = bestOffer.originalPrice
          ? calculateDiscountPercentage(bestOffer.originalPrice, bestOffer.price) ?? 0
          : 0;
        return {
          id: product.id,
          slug: product.slug,
          brand: product.brand,
          name: product.name,
          dealTag: bestOffer.dealTag,
          discount,
          promoCode: product.promoCode,
        };
      })
    : [
        { id: 'demo-1', slug: 'ugreen-nexode-pro-160w-gan-charger',         brand: 'UGREEN',  name: 'Nexode Pro 160W 4-Port GaN',          dealTag: '⚡ Flash Deal',   discount: 31, promoCode: 'UGREEN20' },
        { id: 'demo-2', slug: 'anker-maggo-3-in-1-qi2-foldable-station',    brand: 'Anker',   name: 'MagGo 3-in-1 Qi2 15W Station',       dealTag: 'Ends in 24h',    discount: 27, promoCode: 'ANKER10'  },
        { id: 'demo-3', slug: 'halo-pro-asymmetric-curved-monitor-light-bar', brand: 'Baseus', name: 'HaloBar Pro Asymmetric RGB Light Bar', dealTag: 'Limited Stock', discount: 31, promoCode: undefined  },
      ];

  return (
    <aside
      aria-label="Live Hardware Deals Ticker"
      className="relative z-30 flex h-8 w-full items-center border-b border-slate-800/80 bg-[#0B0F17] text-[11px] select-none"
    >
      {/* Left — LIVE badge */}
      <div className="flex h-full shrink-0 items-center gap-1.5 border-r border-slate-800/70 px-3 z-20">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
        </span>
        <span className="text-[10px] font-black tracking-widest uppercase text-sky-400">
          Live
        </span>
      </div>

      {/* Center — ticker */}
      <div className="relative flex-1 h-full overflow-hidden flex items-center">
        <div aria-hidden="true" className="pointer-events-none absolute left-0 inset-y-0 w-5 bg-gradient-to-r from-[#0B0F17] to-transparent z-10" />
        <div aria-hidden="true" className="pointer-events-none absolute right-0 inset-y-0 w-5 bg-gradient-to-l from-[#0B0F17] to-transparent z-10" />

        <div className="animate-ticker flex items-center gap-8">
          {[...deals, ...deals].map((deal, idx) => (
            <Link
              key={`${deal.id}-${idx}`}
              href={`/catalog/${deal.slug}`}
              className="group inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-80 transition-opacity"
            >
              {/* Brand */}
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-500 group-hover:text-sky-400 transition-colors">
                {deal.brand}
              </span>

              {/* Name */}
              <span className="font-semibold text-slate-200 group-hover:text-white transition-colors">
                {deal.name}
              </span>

              {/* Tag */}
              {deal.dealTag ? (
                <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/10 px-1.5 py-px text-[9px] font-bold text-amber-400 border border-amber-500/20">
                  <Flame className="h-2 w-2 shrink-0" />{deal.dealTag}
                </span>
              ) : deal.discount > 0 ? (
                <span className="rounded bg-emerald-500/10 px-1.5 py-px text-[9px] font-bold text-emerald-400 border border-emerald-500/20">
                  −{deal.discount}%
                </span>
              ) : null}

              {/* Arrow on hover */}
              <ArrowUpRight className="h-3 w-3 text-sky-400 opacity-0 -translate-x-0.5 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />

              {/* Dot separator */}
              <span className="text-slate-700 ml-1">·</span>
            </Link>
          ))}
        </div>
      </div>

      {/* Right — Awin + FTC */}
      <div className="hidden sm:flex h-full shrink-0 items-center gap-2 border-l border-slate-800/70 px-3 z-20 text-[10px] text-slate-500">
        <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
          <ShieldCheck className="h-3 w-3" />Awin Verified
        </span>
        <span className="text-slate-700">·</span>
        <Link
          href={config?.linkHref || '/legal/affiliate-disclosure'}
          className="hover:text-sky-400 transition-colors"
        >
          {config?.linkLabel || 'FTC Disclosure'}
        </Link>
      </div>
    </aside>
  );
}
