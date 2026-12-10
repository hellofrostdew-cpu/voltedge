import type { Product } from '@/types/product';
import type { Guide } from '@/types/guide';
import { resolveOfferTrackingUrl } from '@/lib/affiliate';
import { getSiteUrl } from '@/lib/site-url';

/**
 * Schema.org builders for rich results.
 *
 * Everything here is plain data so it can be unit-tested; the `<JsonLd>`
 * component handles serialisation and escaping. Prices stay USD to match the
 * catalogue.
 */

const SITE_NAME = 'VoltEdge';
const SITE_DESCRIPTION =
  'Independent hardware curation for GaN III chargers, Qi2 MagSafe stations, monitor light bars and Thunderbolt 4 desk setups.';

function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const base = getSiteUrl();
  return `${base}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
}

export function buildOrganizationSchema(): Record<string, unknown> {
  const base = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: base,
    description: SITE_DESCRIPTION,
  };
}

export function buildWebsiteSchema(): Record<string, unknown> {
  const base = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: base,
    description: SITE_DESCRIPTION,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${base}/catalog?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildProductSchema(product: Product): Record<string, unknown> {
  const base = getSiteUrl();
  const url = `${base}/catalog/${product.slug}`;

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.shortDescription,
    sku: product.id,
    category: product.category,
    url,
    image: product.images.map(absoluteUrl),
  };

  if (product.brand) {
    schema.brand = { '@type': 'Brand', name: product.brand };
  }

  const schemaOffers = (Array.isArray(product.offers) ? product.offers : []).filter((offer) => {
    if (!Number.isFinite(offer.price) || offer.price < 0) return false;
    if (offer.inStock && offer.price <= 0) return false;
    return true;
  });

  if (schemaOffers.length > 0) {
    schema.offers = schemaOffers.map((offer) => ({
      '@type': 'Offer',
      price: offer.price,
      priceCurrency: 'USD',
      availability: offer.inStock
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      url: resolveOfferTrackingUrl(offer, product.slug, 'schema'),
      seller: { '@type': 'Organization', name: offer.storeName },
    }));
  }

  if (product.rating > 0 && product.reviewCount > 0) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: product.rating,
      reviewCount: product.reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  if (product.specs.length > 0) {
    schema.additionalProperty = product.specs.map((spec) => ({
      '@type': 'PropertyValue',
      name: spec.label,
      value: spec.value,
    }));
  }

  return schema;
}

export function buildArticleSchema(guide: Guide): Record<string, unknown> {
  const base = getSiteUrl();
  const url = `${base}/guides/${guide.slug}`;
  const { frontmatter } = guide;

  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: frontmatter.title,
    description: frontmatter.excerpt,
    image: [absoluteUrl(frontmatter.coverImage)],
    datePublished: frontmatter.publishedAt,
    dateModified: frontmatter.updatedAt || frontmatter.publishedAt,
    author: { '@type': 'Person', name: frontmatter.author },
    publisher: { '@type': 'Organization', name: SITE_NAME, url: base },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    url,
  };
}

export interface BreadcrumbItem {
  name: string;
  /** Site-relative path. Omit for the current (last) item. */
  path?: string;
}

export function buildBreadcrumbSchema(items: BreadcrumbItem[]): Record<string, unknown> {
  const base = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      ...(item.path ? { item: `${base}${item.path}` } : {}),
    })),
  };
}
