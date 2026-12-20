'use client';

import React from 'react';
import { SiteCopy } from '@/types/site-config';
import { Field, Panel, TextArea, TextInput } from './ui';

interface CopyFieldDef {
  path: string;
  label: string;
  hint: string;
  multiline?: boolean;
  rows?: number;
}

interface CopyGroupDef {
  title: string;
  description: string;
  fields: CopyFieldDef[];
}

const COPY_GROUPS: CopyGroupDef[] = [
  {
    title: 'Brand & Header',
    description: 'Brand tagline, desktop/mobile navigation labels and search placeholders.',
    fields: [
      { path: 'brand.tagline', label: 'Brand tagline', hint: 'Header under the VoltEdge logo.' },
      { path: 'header.allProductsLabel', label: 'All products label', hint: 'Desktop header link to the catalog.' },
      { path: 'header.guidesLabel', label: 'Guides label', hint: 'Desktop header link to /guides.' },
      { path: 'header.searchPlaceholder', label: 'Desktop search placeholder', hint: 'Desktop header search box.' },
      { path: 'header.mobileSearchPlaceholder', label: 'Mobile search placeholder', hint: 'Mobile menu search box.' },
      { path: 'header.mobileCatalogLabel', label: 'Mobile catalog label', hint: 'Mobile menu catalog button.' },
      { path: 'header.mobileGuidesLabel', label: 'Mobile guides label', hint: 'Mobile menu guides button.' },
    ],
  },
  {
    title: 'Homepage — Categories',
    description: 'Section heading, intro and catalog link above the homepage category cards.',
    fields: [
      { path: 'home.categories.heading', label: 'Category section heading', hint: 'Homepage category grid.' },
      { path: 'home.categories.intro', label: 'Category section intro', hint: 'Homepage under the category heading.', multiline: true, rows: 2 },
      { path: 'home.categories.ctaLabel', label: 'Catalog link label', hint: 'Homepage link beside the category heading.' },
    ],
  },
  {
    title: 'Homepage — Deals',
    description: 'Badge, heading, intro, compare button and empty state around the homepage featured products.',
    fields: [
      { path: 'home.deals.badge', label: 'Deals badge', hint: 'Homepage deals section badge.' },
      { path: 'home.deals.heading', label: 'Deals heading', hint: 'Homepage featured deals heading.' },
      { path: 'home.deals.intro', label: 'Deals intro', hint: 'Homepage under the deals heading.', multiline: true, rows: 2 },
      { path: 'home.deals.ctaPrefix', label: 'Compare button prefix', hint: 'Homepage compare-all link before the product count.' },
      { path: 'home.deals.ctaSuffix', label: 'Compare button suffix', hint: 'Homepage compare-all link after the product count.' },
      { path: 'home.deals.emptyState', label: 'Empty state', hint: 'Homepage when no products are marked Featured.', multiline: true, rows: 2 },
    ],
  },
  {
    title: 'Homepage — Trust Blocks',
    description: 'Four trust block headings and paragraphs below the featured deals.',
    fields: [
      ...Array.from({ length: 4 }, (_, index) => [
        { path: `home.trust.items.${index}.heading`, label: `Trust block ${index + 1} heading`, hint: `Homepage trust block ${index + 1}.` },
        { path: `home.trust.items.${index}.body`, label: `Trust block ${index + 1} body`, hint: `Homepage trust block ${index + 1} paragraph.`, multiline: true, rows: 2 },
      ]).flat(),
    ],
  },
  {
    title: 'Homepage — Buying Guides',
    description: 'Badge, heading, intro and link above the homepage guide cards.',
    fields: [
      { path: 'home.guides.badge', label: 'Guides badge', hint: 'Homepage guides section badge.' },
      { path: 'home.guides.heading', label: 'Guides heading', hint: 'Homepage guides section heading.' },
      { path: 'home.guides.intro', label: 'Guides intro', hint: 'Homepage under the guides heading.', multiline: true, rows: 2 },
      { path: 'home.guides.ctaLabel', label: 'All guides link label', hint: 'Homepage link to /guides.' },
    ],
  },
  {
    title: 'Product Cards',
    description: 'Labels shared by product cards on the homepage, catalog and guides.',
    fields: [
      { path: 'productCard.bestsellerLabel', label: 'Featured badge label', hint: 'Product card and product page badge for featured products.' },
      { path: 'productCard.priceCheckedLabel', label: 'Price label', hint: 'Product card above a listed price.' },
      { path: 'productCard.noOfferLabel', label: 'No-offer label', hint: 'Product card when no offer can be shown.' },
      { path: 'productCard.checkPriceLabel', label: 'Check-price CTA', hint: 'Product card outbound buy link.' },
      { path: 'productCard.checkAvailabilityLabel', label: 'Check-availability CTA', hint: 'Product card when no offer is available.' },
      { path: 'productCard.specsLabel', label: 'Specs CTA', hint: 'Product card link to the product page.' },
      { path: 'productCard.checkMerchantLabel', label: 'Merchant note', hint: 'Product card helper when no offer is available.' },
    ],
  },
  {
    title: 'Catalog',
    description: 'Visible catalog page and filter labels.',
    fields: [
      { path: 'catalog.badge', label: 'Catalog badge', hint: 'Top of /catalog.' },
      { path: 'catalog.heading', label: 'Catalog heading', hint: 'Hero heading on /catalog.' },
      { path: 'catalog.intro', label: 'Catalog intro', hint: 'Paragraph under the catalog heading.', multiline: true, rows: 2 },
      { path: 'catalog.searchPlaceholder', label: 'Search placeholder', hint: 'Catalog search input.' },
      { path: 'catalog.sortLabel', label: 'Sort label', hint: 'Catalog sort control.' },
      { path: 'catalog.sortFeatured', label: 'Sort — Featured', hint: 'Catalog sort option.' },
      { path: 'catalog.sortRating', label: 'Sort — Highest Rated', hint: 'Catalog sort option.' },
      { path: 'catalog.sortPriceAsc', label: 'Sort — price ascending', hint: 'Catalog sort option.' },
      { path: 'catalog.sortPriceDesc', label: 'Sort — price descending', hint: 'Catalog sort option.' },
      { path: 'catalog.allProductsLabel', label: 'All products filter', hint: 'Catalog category pill.' },
      { path: 'catalog.quickSpecLabel', label: 'Quick spec filter label', hint: 'Catalog quick-filter row.' },
      { path: 'catalog.resultsPrefix', label: 'Result count prefix', hint: 'Above the catalog grid before the count.' },
      { path: 'catalog.resultsSuffix', label: 'Result count suffix', hint: 'Above the catalog grid after the count.' },
      { path: 'catalog.clearFiltersLabel', label: 'Clear filters label', hint: 'Catalog active-filter control.' },
      { path: 'catalog.emptyHeading', label: 'Empty heading', hint: 'Catalog when no products match.' },
      { path: 'catalog.emptyParagraph', label: 'Empty paragraph', hint: 'Catalog when no products match.', multiline: true, rows: 2 },
      { path: 'catalog.resetFiltersLabel', label: 'Reset filters CTA', hint: 'Catalog empty-state button.' },
    ],
  },
  {
    title: 'Product Page',
    description: 'Visible labels on product detail pages, offers, video and related sections.',
    fields: [
      { path: 'productPage.priceLabel', label: 'Primary price label', hint: 'Product page above the checked price.' },
      { path: 'productPage.soldViaPrefix', label: 'Sold-via prefix', hint: 'Product page before the store name.' },
      { path: 'productPage.buyAtPrefix', label: 'Buy-at CTA prefix', hint: 'Product page outbound button before the store name.' },
      { path: 'productPage.noOfferLabel', label: 'No-offer label', hint: 'Product page when no offer can be shown.' },
      { path: 'productPage.noOfferHelp', label: 'No-offer help', hint: 'Product page under the no-offer price box.' },
      { path: 'productPage.compareOffersHeading', label: 'Offers heading', hint: 'Product page offer list heading.' },
      { path: 'productPage.availableStatus', label: 'Available status', hint: 'Product offer row when marked available when checked.' },
      { path: 'productPage.unavailableStatus', label: 'Unavailable status', hint: 'Product offer row when not marked available.' },
      { path: 'productPage.termsNote', label: 'Checkout terms note', hint: 'Product offer row beside availability.' },
      { path: 'productPage.checkAvailabilityLabel', label: 'Check-availability CTA', hint: 'Product page when no offer is available.' },
      { path: 'productPage.offerAvailableCta', label: 'Offer row CTA', hint: 'Product offer row when available.' },
      { path: 'productPage.offerUnavailableCta', label: 'Offer row unavailable CTA', hint: 'Product offer row when unavailable.' },
      { path: 'productPage.brandSpecLabel', label: 'Brand spec label', hint: 'Product page beside the brand name.' },
      { path: 'productPage.featuredBadge', label: 'Featured product badge', hint: 'Product image badge for featured products.' },
      { path: 'productPage.specsHeading', label: 'Specifications heading', hint: 'Product specification table heading.' },
      { path: 'productPage.affiliateNote', label: 'Affiliate note', hint: 'Product page near the offer/affiliate area.', multiline: true, rows: 2 },
      { path: 'productPage.videoBadge', label: 'Video badge', hint: 'Product video section badge.' },
      { path: 'productPage.videoHeading', label: 'Video heading', hint: 'Product video section heading.' },
      { path: 'productPage.videoCaption', label: 'Video caption', hint: 'Product video caption. Use {brand} for the product brand.', multiline: true, rows: 2 },
      { path: 'productPage.relatedGuidesBadge', label: 'Related guides badge', hint: 'Product page related guides section.' },
      { path: 'productPage.relatedGuidesHeading', label: 'Related guides heading', hint: 'Product page related guides heading.' },
      { path: 'productPage.relatedGuidesIntro', label: 'Related guides intro', hint: 'Product page related guides paragraph.', multiline: true, rows: 2 },
      { path: 'productPage.readGuideLabel', label: 'Read-guide link', hint: 'Product page related guide card.' },
      { path: 'productPage.relatedProductsPrefix', label: 'Related products prefix', hint: 'Product page related products heading before the category name.' },
    ],
  },
  {
    title: 'Guide Cards, Hub & Detail',
    description: 'Guide card labels, /guides hub copy and guide detail labels.',
    fields: [
      { path: 'guideCard.readGuideLabel', label: 'Guide card link', hint: 'Guide cards on the homepage and /guides.' },
      { path: 'guideCard.authorPrefix', label: 'Author prefix', hint: 'Guide card before the author name.' },
      { path: 'guideCard.fallbackCategoryLabel', label: 'Fallback category', hint: 'Guide card when no category label exists.' },
      { path: 'guidesHub.badge', label: 'Hub badge', hint: '/guides page badge.' },
      { path: 'guidesHub.heading', label: 'Hub heading', hint: '/guides hero heading.' },
      { path: 'guidesHub.intro', label: 'Hub intro', hint: '/guides hero paragraph.', multiline: true, rows: 2 },
      { path: 'guidePage.badge', label: 'Guide badge', hint: 'Top of every guide detail page.' },
      { path: 'guidePage.sidebarHeading', label: 'Sidebar heading', hint: 'Guide detail editorial sidebar.' },
      { path: 'guidePage.sidebarBody', label: 'Sidebar body', hint: 'Guide detail editorial sidebar paragraph.', multiline: true, rows: 3 },
      { path: 'guidePage.featuredBadge', label: 'Featured products badge', hint: 'Guide detail featured products section.' },
      { path: 'guidePage.picksHeading', label: 'Featured products heading', hint: 'Guide detail featured products heading.' },
      { path: 'guidePage.guidesBreadcrumbLabel', label: 'Guides breadcrumb', hint: 'Guide detail breadcrumb link to /guides.' },
      { path: 'guidePage.tocHeading', label: 'Table of contents heading', hint: 'Guide detail sidebar table of contents.' },
    ],
  },
  {
    title: 'Footer',
    description: 'Footer disclosure, headings, legal link labels, copyright and price note.',
    fields: [
      { path: 'footer.disclosureText', label: 'FTC affiliate disclosure', hint: 'Unconditional footer compliance banner. Blank values are rejected.', multiline: true, rows: 3 },
      { path: 'footer.blurb', label: 'Brand blurb', hint: 'Footer brand column paragraph.', multiline: true, rows: 2 },
      { path: 'footer.categoriesHeading', label: 'Categories heading', hint: 'Footer category column.' },
      { path: 'footer.guidesHeading', label: 'Guides heading', hint: 'Footer guide links column.' },
      { path: 'footer.legalHeading', label: 'Legal heading', hint: 'Footer legal column.' },
      { path: 'footer.guidesFallbackLabel', label: 'No-guides fallback', hint: 'Footer when no guide records are available.' },
      { path: 'footer.aboutLabel', label: 'About link label', hint: 'Footer link to the About page.' },
      { path: 'footer.contactLabel', label: 'Contact link label', hint: 'Footer link to the Contact page.' },
      { path: 'footer.affiliateLabel', label: 'Affiliate link label', hint: 'Footer link to the affiliate disclosure page.' },
      { path: 'footer.privacyLabel', label: 'Privacy link label', hint: 'Footer link to the privacy page.' },
      { path: 'footer.termsLabel', label: 'Terms link label', hint: 'Footer link to the terms page.' },
      { path: 'footer.analyticsSettingsLabel', label: 'Analytics settings label', hint: 'Footer button that opens consent settings.' },
      { path: 'footer.copyrightName', label: 'Copyright name', hint: 'Footer copyright line.' },
      { path: 'footer.rightsLabel', label: 'Rights label', hint: 'Footer copyright line after the year/name.' },
      { path: 'footer.priceNote', label: 'Price note', hint: 'Footer bottom price/check-date note.', multiline: true, rows: 2 },
    ],
  },
  {
    title: '404 Page',
    description: 'Visible heading, paragraph and button labels on the 404 page.',
    fields: [
      { path: 'notFound.heading', label: '404 heading', hint: 'Visible 404 heading.' },
      { path: 'notFound.paragraph', label: '404 paragraph', hint: 'Visible 404 paragraph.', multiline: true, rows: 2 },
      { path: 'notFound.homeButtonLabel', label: 'Home button', hint: '404 button linking to /.' },
      { path: 'notFound.catalogButtonLabel', label: 'Catalog button', hint: '404 button linking to /catalog.' },
    ],
  },
];

function readPath(source: unknown, path: string): string {
  return path.split('.').reduce<unknown>((value, key) => {
    if (value && typeof value === 'object') return (value as Record<string, unknown>)[key];
    return undefined;
  }, source) as string;
}

function writePath<T>(source: T, path: string, value: string): T {
  const keys = path.split('.');
  const clone = JSON.parse(JSON.stringify(source)) as T;
  let cursor = clone as Record<string, unknown>;
  for (let index = 0; index < keys.length - 1; index += 1) {
    cursor = cursor[keys[index]] as Record<string, unknown>;
  }
  cursor[keys[keys.length - 1]] = value;
  return clone;
}

export function SiteCopyEditor({
  copy,
  onChange,
}: {
  copy: SiteCopy;
  onChange: (next: SiteCopy) => void;
}) {
  return (
    <Panel className="p-5">
      <h2 className="mb-1 text-xs font-extrabold uppercase tracking-wider text-slate-200">
        Shared page copy
      </h2>
      <p className="mb-4 text-[11px] text-slate-500">
        Grouped by where the text appears. Product names, guide titles, category names, prices,
        counts and dates stay in their own editors and are not duplicated here.
      </p>

      <div className="space-y-3">
        {COPY_GROUPS.map((group) => (
          <details key={group.title} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
            <summary className="cursor-pointer text-xs font-bold text-slate-200">
              {group.title}
            </summary>
            <p className="mt-2 text-[11px] text-slate-500">{group.description}</p>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {group.fields.map((field) => (
                <Field
                  key={field.path}
                  label={field.label}
                  hint={field.hint}
                  className={field.multiline ? 'sm:col-span-2' : undefined}
                >
                  {field.multiline ? (
                    <TextArea
                      value={readPath(copy, field.path)}
                      onChange={(event) => onChange(writePath(copy, field.path, event.target.value))}
                      rows={field.rows ?? 2}
                    />
                  ) : (
                    <TextInput
                      value={readPath(copy, field.path)}
                      onChange={(event) => onChange(writePath(copy, field.path, event.target.value))}
                    />
                  )}
                </Field>
              ))}
            </div>
          </details>
        ))}
      </div>
    </Panel>
  );
}
