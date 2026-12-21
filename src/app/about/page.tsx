import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { languageAlternates } from '@/lib/i18n/config';
import { buildPageOpenGraph } from '@/lib/seo';

export const runtime = 'edge';

export const metadata: Metadata = {
  title: { absolute: 'About VoltEdge | Curated Tech Deals and Buying Guides' },
  description:
    'Learn how VoltEdge selects tech products, checks listing details and prices, and explains its affiliate links.',
  alternates: { canonical: '/about', languages: languageAlternates('/about') },
  robots: { index: true, follow: true },
  openGraph: buildPageOpenGraph({
    title: 'About VoltEdge | Curated Tech Deals and Buying Guides',
    description:
      'Learn how VoltEdge selects tech products, checks listing details and prices, and explains its affiliate links.',
    url: '/about',
  }),
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-8 sm:p-10 space-y-6">
        <h1 className="text-3xl font-extrabold text-white">About VoltEdge</h1>

        <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
          <h2 className="text-lg font-bold text-white pt-2">What VoltEdge does</h2>
          <p>
            VoltEdge is an independent tech-curation and buying-guide website covering power and
            charging, desk setup, audio and everyday carry, and travel and car technology.
          </p>
          <p>
            We help readers compare product features, understand important specifications, and
            decide whether a product fits their needs before visiting the retailer.
          </p>
          <p>VoltEdge does not sell products directly and does not process orders or payments.</p>

          <h2 className="text-lg font-bold text-white pt-2">How products are selected</h2>
          <p>
            Products are selected for relevance to VoltEdge&apos;s categories, useful features,
            clear specifications, and value for the intended use. A product is not added simply
            because it is popular or because a retailer promotes it.
          </p>
          <p>Before a product is published or updated, we check the retailer listing for:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>The exact product and variant</li>
            <li>Brand and model information</li>
            <li>Key specifications</li>
            <li>Displayed price and price-check date</li>
            <li>Rating and review count when the retailer provides them</li>
            <li>The destination reached by the buy link</li>
          </ul>
          <p>
            Unless a page explicitly says otherwise, VoltEdge does not claim to have physically
            tested a product. Product information is checked against the retailer listing and
            available manufacturer information, but specifications and availability can change.
          </p>

          <h2 className="text-lg font-bold text-white pt-2">Prices and availability</h2>
          <p>
            Prices shown on VoltEdge are checked on the date shown with the product. Retailer
            prices, discounts, shipping charges, taxes, stock, and available variants can change
            without notice.
          </p>
          <p>
            Always confirm the final price, variant, delivery terms, and return conditions on the
            retailer&apos;s website before purchasing.
          </p>

          <h2 className="text-lg font-bold text-white pt-2">Affiliate disclosure</h2>
          <p>
            VoltEdge currently links to products on AliExpress through affiliate links provided by
            Awin. If you buy through one of these links, VoltEdge may earn a commission at no
            additional cost to you.
          </p>
          <p>
            Affiliate links help support the website. They do not change the price you pay, and the
            retailer remains responsible for the sale, payment, shipping, returns, refunds, and
            warranty service.
          </p>
          <p>
            Read the full{' '}
            <Link href="/legal/affiliate-disclosure" className="text-sky-400 hover:text-sky-300 underline underline-offset-2 transition">
              Affiliate Disclosure
            </Link>
            .
          </p>

          <h2 className="text-lg font-bold text-white pt-2">Buying guides</h2>
          <p>
            VoltEdge buying guides explain the specifications and trade-offs that matter for a
            particular use case. They are intended to make technical choices clearer, not to replace
            the retailer&apos;s product information or professional advice where safety or
            compatibility is critical.
          </p>
          <p>
            Browse the{' '}
            <Link href="/catalog" className="text-sky-400 hover:text-sky-300 underline underline-offset-2 transition">
              product catalog
            </Link>{' '}
            or read the{' '}
            <Link href="/guides" className="text-sky-400 hover:text-sky-300 underline underline-offset-2 transition">
              buying guides
            </Link>
            .
          </p>

          <h2 className="text-lg font-bold text-white pt-2">Corrections</h2>
          <p>
            If you find an incorrect specification, an outdated price, or a broken product link,
            please tell us through the{' '}
            <Link href="/contact" className="text-sky-400 hover:text-sky-300 underline underline-offset-2 transition">
              Contact page
            </Link>
            . Corrections help keep VoltEdge accurate.
          </p>
        </div>
      </div>
    </div>
  );
}
