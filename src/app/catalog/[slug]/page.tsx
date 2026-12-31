import React from 'react';
import type { Metadata } from 'next';
import type { StoreOffer } from '@/types/product';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ExternalLink,
  CheckCircle2,
  ShieldCheck,
  Cpu,
  ChevronRight,
  Zap,
} from 'lucide-react';
import {
  getProductBySlug,
  getProductsByCategory,
  getLowestInStockOffer,
} from '@/lib/data/products';
import { getCategoryById } from '@/lib/data/categories';
import { languageAlternates } from '@/lib/i18n/config';
import { resolveOfferTrackingUrl } from '@/lib/affiliate';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildBreadcrumbSchema,
  buildProductSchema,
  type BreadcrumbItem,
} from '@/lib/structured-data';
import { formatPrice } from '@/lib/utils';
import { AffiliateLink } from '@/components/ui/AffiliateLink';
import { SafeImage } from '@/components/ui/SafeImage';
import { VideoEmbed } from '@/components/ui/VideoEmbed';
import { OfferPrice } from '@/components/product/OfferPrice';
import { ProductPrice } from '@/components/product/ProductPrice';
import { parseVideoUrl } from '@/lib/video';
import { Badge } from '@/components/ui/Badge';
import { RatingStars } from '@/components/ui/RatingStars';
import { ProductCard } from '@/components/catalog/ProductCard';
import { ProductDisclaimer } from '@/components/catalog/ProductDisclaimer';
import { buildAffiliateClickPayload } from '@/lib/analytics';
import { CtaLink } from '@/components/analytics/CtaLink';
import { ProductViewTracker } from '@/components/analytics/ProductViewTracker';
import { getGuidesForProduct } from '@/lib/guides';
import { getSiteConfigSafe } from '@/lib/data/site-config';
import { SHARE_IMAGE } from '@/lib/seo';

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

function checkedPriceLabel(aliExpressLabel: string, offer: StoreOffer): string {
  const isAliExpress =
    offer.network === 'aliexpress' || offer.storeName.toLowerCase().includes('aliexpress');
  return isAliExpress ? aliExpressLabel : 'Checked price';
}

export const runtime = 'edge';

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;

  try {
    const product = await getProductBySlug(slug);
    if (!product) {
      return { title: 'Product Not Found' };
    }

    const bestOffer = getLowestInStockOffer(product);
    const path = `/catalog/${product.slug}`;
    const title = bestOffer
      ? `${product.name} — Specs & Listed Price (${formatPrice(bestOffer.price)})`
      : `${product.name} — Specs & Availability`;
    return {
      title,
      description: product.shortDescription,
      alternates: { canonical: path, languages: languageAlternates(path) },
      openGraph: {
        type: 'website',
        locale: 'en_US',
        siteName: 'VoltEdge',
        url: path,
        title,
        description: product.shortDescription,
        images: [SHARE_IMAGE],
      },
    };
  } catch (error) {
    // A data-store failure must reach the page (and error.tsx), not crash the
    // metadata phase with an unhelpful error.
    console.error('[metadata] product metadata failed.', error);
    return { title: 'Product' };
  }
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const [category, config] = await Promise.all([
    getCategoryById(product.category),
    getSiteConfigSafe(),
  ]);
  const copy = config.siteCopy.productPage;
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
  const offerHeadingStore =
    displayOffer ?? product.offers.find((offer) => offer?.storeName?.trim());
  const offerHeadingStoreName = offerHeadingStore?.storeName?.trim();
  const offerHeading = offerHeadingStoreName
    ? offerHeadingStore?.network === 'aliexpress' ||
      offerHeadingStoreName.toLowerCase().includes('aliexpress')
      ? 'ALIEXPRESS OFFER'
      : `${offerHeadingStoreName.toUpperCase()} OFFER`
    : copy.compareOffersHeading;
  const primaryTrackingUrl = displayOffer
    ? resolveOfferTrackingUrl(displayOffer, product.slug, 'product-main')
    : null;
  const video = parseVideoUrl(product.videoUrl);
  const relatedProducts = (await getProductsByCategory(product.category))
    .filter((p) => p.id !== product.id)
    .slice(0, 4);
  const relatedGuides = (await getGuidesForProduct(product.slug)).slice(0, 3);

  const breadcrumbItems: BreadcrumbItem[] = [
    { name: 'Home', path: '/' },
    { name: 'Catalog', path: '/catalog' },
    ...(category
      ? [{ name: category.shortName, path: `/catalog?category=${category.id}` }]
      : []),
    { name: product.name },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-16">
      <JsonLd data={[buildProductSchema(product), buildBreadcrumbSchema(breadcrumbItems)]} />
      <ProductViewTracker
        productSlug={product.slug}
        productName={product.name}
        category={product.category}
        brand={product.brand}
        offerCount={product.offers.length}
        hasInStockOffer={Boolean(bestOffer)}
        lowestInStockPrice={bestOffer?.price}
      />
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400">
        <Link href="/" className="hover:text-sky-400">Home</Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
        <Link href="/catalog" className="hover:text-sky-400">Catalog</Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
        {category && (
          <>
            <Link href={`/catalog?category=${category.id}`} className="hover:text-sky-400">
              {category.shortName}
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
          </>
        )}
        <span className="text-slate-200 font-medium truncate max-w-xs">{product.name}</span>
      </nav>

      {/* Main Product Hero Grid */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left: Product Gallery */}
        <div className="lg:col-span-6 space-y-4">
          <div className="relative h-80 sm:h-[420px] w-full overflow-hidden rounded-3xl border border-slate-800 bg-slate-950">
            <SafeImage
              src={product.images[0]}
              alt={product.name}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
            />
            <div className="absolute top-4 left-4 flex gap-2">
              {product.brand && <Badge variant="electric">{product.brand}</Badge>}
              {product.bestseller && <Badge variant="violet">⚡ {copy.featuredBadge}</Badge>}
            </div>
          </div>

          {product.images.length > 1 && (
            <div className="grid grid-cols-2 gap-4">
              {product.images.map((imgUrl, idx) => (
                <div
                  key={imgUrl}
                  className="relative h-28 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950"
                >
                  <SafeImage
                    src={imgUrl}
                    alt={`${product.name} view ${idx + 1}`}
                    fill
                    sizes="25vw"
                    className="object-cover opacity-90 hover:opacity-100 transition"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Specs, Multi-Store Price Comparison, & Affiliate CTA */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <div className="flex items-center gap-3 mb-2">
              {product.brand && (
                <>
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
                    {product.brand} {copy.brandSpecLabel}
                  </span>
                  <span>•</span>
                </>
              )}
              {product.rating > 0 && <RatingStars rating={product.rating} reviewCount={product.reviewCount} />}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight">
              {product.name}
            </h1>
            {product.description && (
              <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                {product.description}
              </p>
            )}
          </div>

          {/* Primary Best Price Highlight Box */}
          <div className="rounded-2xl border border-sky-500/30 bg-slate-900/80 p-5 shadow-electric-glow">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                {(!displayOffer || displayOfferHasPrice) && (
                  <span className="text-xs font-semibold text-sky-300 uppercase tracking-wide">
                    {displayOffer ? checkedPriceLabel(copy.priceLabel, displayOffer) : copy.noOfferLabel}
                  </span>
                )}
                <div className="flex items-baseline gap-3 mt-1">
                  {displayOffer ? (
                    displayOfferHasPrice ? (
                      <OfferPrice
                        offer={displayOffer}
                        priceClassName="text-3xl font-extrabold text-white"
                        compareAtClassName="text-base font-medium text-slate-400"
                        saveClassName="rounded bg-emerald-500/15 px-1.5 py-0.5 text-xs font-bold text-emerald-300"
                      />
                    ) : (
                      <span className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
                        Check price at the store
                      </span>
                    )
                  ) : (
                    <span className="text-3xl font-extrabold text-white">—</span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {displayOffer ? (
                    <>{copy.soldViaPrefix} <strong className="text-slate-200">{displayOffer.storeName}</strong></>
                  ) : (
                    copy.noOfferHelp
                  )}
                </p>
                {displayOffer ? (
                  <ProductPrice
                    storeName={displayOffer.storeName}
                    priceCheckedAt={product.priceCheckedAt}
                    className="mt-1"
                  />
                ) : null}
              </div>

              {displayOffer && primaryTrackingUrl ? (
                <AffiliateLink
                  href={primaryTrackingUrl}
                  analytics={buildAffiliateClickPayload(product, displayOffer, 'product-main', {
                    sourceProductSlug: product.slug,
                    sourcePageType: 'product',
                    intent: displayOffer.inStock ? 'view_deal' : 'check_availability',
                  })}
                  className="w-full sm:w-auto rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 px-6 py-3.5 text-sm font-extrabold text-slate-950 hover:brightness-110 shadow-lg"
                >
                  {displayOfferHasPrice || displayOffer.inStock ? (
                    <>{copy.buyAtPrefix} {displayOffer.storeName.split(' ')[0]}</>
                  ) : (
                    <>{copy.offerUnavailableCta}</>
                  )}{' '}
                  <ExternalLink className="ml-2 h-4 w-4" />
                </AffiliateLink>
              ) : (
                <CtaLink
                  href={`/catalog/${product.slug}`}
                  ctaName="Check availability"
                  ctaLocation="ProductDetail"
                  sourceProductSlug={product.slug}
                  sourcePageType="product"
                  className="w-full sm:w-auto rounded-xl border border-slate-600 bg-slate-800 px-6 py-3.5 text-sm font-extrabold text-slate-100 hover:border-sky-400/50"
                >
                  {copy.checkAvailabilityLabel}
                </CtaLink>
              )}
            </div>

            {displayOffer ? (
              <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-slate-400">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 text-emerald-400 shrink-0" />
                {copy.affiliateNote}
              </p>
            ) : null}
          </div>

          {/* Multi-Store Offer Comparison Table */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Zap className="h-4 w-4 text-sky-400" /> {offerHeading}
            </h2>
            <div className="space-y-2.5">
              {product.offers.map((offer) => {
                const offerUrl = resolveOfferTrackingUrl(offer, product.slug, 'product-offer');
                const offerHasValidPrice = Number.isFinite(offer.price) && offer.price > 0;
                return (
                  <div
                    key={offer.storeName}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 hover:border-slate-700 transition"
                  >
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-bold text-white">{offer.storeName}</p>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {offer.inStock
                            ? `${copy.availableStatus} • ${copy.termsNote}`
                            : copy.unavailableStatus}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        {offerHasValidPrice ? (
                          <OfferPrice
                            offer={offer}
                            priceClassName="text-base font-extrabold text-white"
                            compareAtClassName="text-xs font-medium text-slate-500"
                            saveClassName="text-[11px] font-bold text-emerald-300"
                            groupClassName="justify-end"
                          />
                        ) : (
                          <span className="text-xs font-semibold text-sky-300">
                            Check price at the store
                          </span>
                        )}
                      </div>
                      <AffiliateLink
                        href={offerUrl}
                        analytics={buildAffiliateClickPayload(product, offer, 'product-offer', {
                          sourceProductSlug: product.slug,
                          sourcePageType: 'product',
                          intent: offer.inStock ? 'view_deal' : 'check_availability',
                        })}
                        className="rounded-lg border border-sky-400/40 bg-sky-500/10 px-3.5 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/20"
                      >
                        {offer.inStock ? copy.offerAvailableCta : copy.offerUnavailableCta} <ExternalLink className="ml-1.5 h-3 w-3" />
                      </AffiliateLink>
                    </div>
                  </div>
                );
              })}
            </div>
            <ProductDisclaimer />
          </div>

          {/* Technical Specifications Table */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3 flex items-center gap-1.5">
              <Cpu className="h-4 w-4 text-purple-400" /> {copy.specsHeading}
            </h2>
            <dl className="divide-y divide-slate-800/80 text-xs">
              {product.specs.map((spec) => (
                <div key={spec.label} className="py-2.5 flex items-center justify-between">
                  <dt className="text-slate-400 font-medium">{spec.label}</dt>
                  <dd className="text-slate-100 font-semibold">{spec.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>

      {/* Hardware in Action — showcase video */}
      {video && (
        <section className="pt-10 border-t border-slate-800/80">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <Badge variant="violet" className="mb-2">▶ {copy.videoBadge}</Badge>
              <h2 className="text-2xl font-extrabold text-white">{copy.videoHeading}</h2>
              <p className="mt-1 text-xs text-slate-400">
                {copy.videoCaption.replace('{brand}', product.brand ?? '').replace(/\s+/g, ' ').trim()}
              </p>
            </div>
            <a
              href={video.watchUrl}
              target="_blank"
              rel="nofollow sponsored noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-sky-400/50 hover:text-white"
            >
              Open on {video.kind === 'mp4' ? 'source' : video.kind === 'vimeo' ? 'Vimeo' : 'YouTube'}{' '}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <VideoEmbed url={product.videoUrl} title={product.name} poster={product.images[0]} />
        </section>
      )}

      {/* Guides that recommend this product */}
      {relatedGuides.length > 0 && (
        <section className="pt-10 border-t border-slate-800/80">
          <div className="mb-6">
            <Badge variant="electric" className="mb-2">{copy.relatedGuidesBadge}</Badge>
            <h2 className="text-2xl font-extrabold text-white">{copy.relatedGuidesHeading}</h2>
            <p className="mt-1 text-sm text-slate-400">
              {copy.relatedGuidesIntro}
            </p>
          </div>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {relatedGuides.map((relatedGuide) => (
              <li key={relatedGuide.slug}>
                <Link
                  href={`/guides/${relatedGuide.slug}`}
                  className="block h-full rounded-2xl border border-slate-800 bg-slate-900/50 p-5 transition hover:border-sky-400/50"
                >
                  <p className="font-bold text-white">{relatedGuide.frontmatter.title}</p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    {relatedGuide.frontmatter.excerpt}
                  </p>
                  <p className="mt-4 text-xs font-semibold text-sky-300">{copy.readGuideLabel}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Related Products Section */}
      {relatedProducts.length > 0 && (
        <section className="pt-10 border-t border-slate-800/80">
          <h2 className="text-2xl font-extrabold text-white mb-6">
            {copy.relatedProductsPrefix} {category?.shortName}
          </h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
          <ProductDisclaimer />
        </section>
      )}
    </div>
  );
}
