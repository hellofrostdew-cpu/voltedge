import { z } from 'zod';
import { PRODUCT_CATEGORY_IDS } from '@/types/product';
import { VIDEO_HINT, parseVideoUrl } from '@/lib/video';
import { DEFAULT_AFFILIATE_DISCLOSURE_TEXT, DEFAULT_SITE_COPY } from './default-site-config';

const httpsUrl = z
  .string()
  .trim()
  .min(8)
  .max(2000)
  .refine((v) => v.startsWith('https://'), { message: 'Must be an https:// URL' });

const ratingSchema = z
  .number()
  .finite()
  .min(0)
  .max(5)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8, {
    message: 'Rating can have at most two decimal places',
  });

/** Admin-supplied image: https URL, or a local absolute path. */
export const imageUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .refine((v) => v.startsWith('https://') || (v.startsWith('/') && !v.startsWith('//')), {
    message: 'Image must be an https:// URL or a single-slash path',
  });

/** Same-origin path or https URL — never `javascript:` or protocol-relative `//`. */
export const safeHrefSchema = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine(
    (v) => (v.startsWith('/') ? !v.startsWith('//') : /^https?:\/\//i.test(v)),
    { message: 'Link must be a path starting with / or an http(s) URL' }
  );

export const promoCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(/^[A-Za-z0-9._-]+$/, {
    message: 'Use letters, numbers, dots, dashes or underscores only',
  });

export const discountBadgeSchema = z.string().trim().min(3).max(90);

export const videoUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => parseVideoUrl(v) !== null, { message: VIDEO_HINT });

/** Treats an empty admin field as "not set" instead of a validation failure. */
const optionalString = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    schema.optional()
  );

/** ISO timestamp or parseable date; absent for legacy products. */
const priceCheckedAtSchema = optionalString(
  z
    .string()
    .trim()
    .max(80)
    .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Use a valid date' })
);

/** Hero media: https URL or an absolute public path. Blocks javascript:/data:. */
const heroMediaUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .refine((v) => v.startsWith('https://') || v.startsWith('/'), {
    message: 'Use an https:// URL or a path starting with /',
  });

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Use lowercase letters, numbers and single hyphens only',
  });

export const techSpecSchema = z.object({
  label: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(160),
  highlight: z.boolean().optional(),
});

export const storeOfferSchema = z
  .object({
    storeName: z.string().trim().min(1).max(120),
    network: z.enum(['awin', 'aliexpress', 'direct']),
    advertiserId: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z
        .string()
        .trim()
        .regex(/^\d{1,10}$/, { message: 'Merchant ID must be numeric' })
        .optional()
    ),
    price: z.number().finite().min(0).max(1_000_000),
    compareAtPrice: z.number().finite().min(0).max(1_000_000).optional(),
    originalPrice: z.number().finite().min(0).max(1_000_000).optional(),
    url: httpsUrl,
    inStock: z.boolean(),
    badge: z.enum(['official', 'bestseller', 'fast-ship']).optional(),
    dealTag: optionalString(z.string().trim().min(1).max(48)),
  })
  .superRefine((offer, ctx) => {
    if (offer.compareAtPrice === undefined) return;
    if (offer.price <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['compareAtPrice'],
        message: 'Add a listed price before adding a compare-at price.',
      });
      return;
    }
    if (offer.compareAtPrice <= offer.price) {
      ctx.addIssue({
        code: 'custom',
        path: ['compareAtPrice'],
        message: 'Compare-at price must be greater than the listed price.',
      });
    }
  });

export const productSchema = z.object({
  id: z.string().trim().min(1).max(120),
  slug: slugSchema,
  name: z.string().trim().min(2).max(200),
  brand: z.string().trim().max(120).optional(),
  category: z.enum(PRODUCT_CATEGORY_IDS as [string, ...string[]]),
  shortDescription: z.string().trim().min(5).max(400),
  /** Optional. Empty strings are allowed so the admin can clear it. */
  description: z.string().trim().max(8000).optional(),
  images: z.array(imageUrlSchema).min(1).max(8),
  specs: z.array(techSpecSchema).min(0).max(24),
  offers: z.array(storeOfferSchema).min(1).max(8),
  rating: ratingSchema,
  reviewCount: z.number().int().min(0).max(1_000_000),
  featured: z.boolean().optional(),
  bestseller: z.boolean().optional(),
  promoCode: optionalString(promoCodeSchema),
  customDiscountBadge: optionalString(discountBadgeSchema),
  videoUrl: optionalString(videoUrlSchema),
  visible: z.boolean().optional(),
  reviewStatus: z.enum(['draft', 'needs_review', 'published']).optional().default('published'),
  sourceUrl: optionalString(z.string().trim().max(2000)),
  lastFetchedAt: optionalString(z.string().trim().max(80)),
  priceCheckedAt: priceCheckedAtSchema,
  fetchWarnings: z.array(z.string().trim().min(1).max(800)).max(100).optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

/**
 * Lenient editorial schema. Incomplete products can be saved as `draft` or
 * `needs_review`; `productSchema` remains the hard gate for `published`.
 */
export const productDraftSchema = z.object({
  id: z.string().trim().min(1).max(120),
  slug: slugSchema,
  name: z.string().trim().min(1).max(200),
  brand: z.string().trim().max(120).optional(),
  category: z.enum(PRODUCT_CATEGORY_IDS as [string, ...string[]]),
  shortDescription: z.string().trim().max(400).default(''),
  description: z.string().trim().max(8000).optional(),
  images: z.array(imageUrlSchema).max(8).default([]),
  specs: z.array(techSpecSchema).max(24).default([]),
  offers: z.array(storeOfferSchema).max(8).default([]),
  rating: ratingSchema.default(0),
  reviewCount: z.number().int().min(0).max(1_000_000).default(0),
  featured: z.boolean().optional(),
  bestseller: z.boolean().optional(),
  promoCode: optionalString(promoCodeSchema),
  customDiscountBadge: optionalString(discountBadgeSchema),
  videoUrl: optionalString(videoUrlSchema),
  visible: z.boolean().optional(),
  reviewStatus: z.enum(['draft', 'needs_review', 'published']).optional().default('needs_review'),
  sourceUrl: optionalString(z.string().trim().max(2000)),
  lastFetchedAt: optionalString(z.string().trim().max(80)),
  priceCheckedAt: priceCheckedAtSchema,
  fetchWarnings: z.array(z.string().trim().min(1).max(800)).max(100).optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export const categoryInfoSchema = z.object({
  id: z.enum(PRODUCT_CATEGORY_IDS as [string, ...string[]]),
  name: z.string().trim().min(2).max(120),
  shortName: z.string().trim().min(2).max(60),
  description: z.string().trim().min(5).max(400),
  iconName: z.string().trim().min(1).max(40),
  badgeText: z.string().trim().min(1).max(60),
});

export const heroStatSchema = z.object({
  value: z.string().trim().min(1).max(20),
  label: z.string().trim().min(2).max(80),
  tone: z.enum(['sky', 'violet', 'emerald']),
});

const copyString = (max = 600) => z.string().trim().min(1).max(max);
const longCopyString = z.string().trim().min(10).max(2000);

const trustCopyItemSchema = z.object({
  heading: copyString(120),
  body: copyString(800),
});

export const siteCopySchema = z.object({
  brand: z.object({
    tagline: copyString(80),
  }),
  header: z.object({
    allProductsLabel: copyString(60),
    guidesLabel: copyString(60),
    searchPlaceholder: copyString(160),
    mobileSearchPlaceholder: copyString(160),
    mobileCatalogLabel: copyString(80),
    mobileGuidesLabel: copyString(80),
  }),
  home: z.object({
    categories: z.object({
      heading: copyString(120),
      intro: copyString(600),
      ctaLabel: copyString(80),
    }),
    deals: z.object({
      badge: copyString(80),
      heading: copyString(120),
      intro: copyString(600),
      ctaPrefix: copyString(60),
      ctaSuffix: copyString(60),
      emptyState: copyString(400),
    }),
    trust: z.object({
      items: z.tuple([
        trustCopyItemSchema,
        trustCopyItemSchema,
        trustCopyItemSchema,
        trustCopyItemSchema,
      ]),
    }),
    guides: z.object({
      badge: copyString(80),
      heading: copyString(120),
      intro: copyString(600),
      ctaLabel: copyString(80),
    }),
  }),
  productCard: z.object({
    bestsellerLabel: copyString(60),
    priceCheckedLabel: copyString(60),
    noOfferLabel: copyString(80),
    checkPriceLabel: copyString(60),
    checkAvailabilityLabel: copyString(80),
    specsLabel: copyString(40),
    checkMerchantLabel: copyString(80),
  }),
  catalog: z.object({
    badge: copyString(100),
    heading: copyString(160),
    intro: copyString(600),
    searchPlaceholder: copyString(240),
    sortLabel: copyString(60),
    sortFeatured: copyString(80),
    sortRating: copyString(80),
    sortPriceAsc: copyString(80),
    sortPriceDesc: copyString(80),
    allProductsLabel: copyString(80),
    quickSpecLabel: copyString(80),
    resultsPrefix: copyString(60),
    resultsSuffix: copyString(120),
    clearFiltersLabel: copyString(80),
    emptyHeading: copyString(120),
    emptyParagraph: copyString(600),
    resetFiltersLabel: copyString(80),
  }),
  productPage: z.object({
    priceLabel: copyString(100),
    soldViaPrefix: copyString(60),
    buyAtPrefix: copyString(60),
    noOfferLabel: copyString(120),
    noOfferHelp: copyString(300),
    compareOffersHeading: copyString(100),
    availableStatus: copyString(160),
    unavailableStatus: copyString(120),
    termsNote: copyString(160),
    checkAvailabilityLabel: copyString(80),
    offerAvailableCta: copyString(80),
    offerUnavailableCta: copyString(80),
    brandSpecLabel: copyString(80),
    featuredBadge: copyString(60),
    specsHeading: copyString(120),
    affiliateNote: copyString(400),
    videoBadge: copyString(80),
    videoHeading: copyString(120),
    videoCaption: copyString(400),
    relatedGuidesBadge: copyString(80),
    relatedGuidesHeading: copyString(120),
    relatedGuidesIntro: copyString(400),
    readGuideLabel: copyString(80),
    relatedProductsPrefix: copyString(120),
  }),
  guideCard: z.object({
    readGuideLabel: copyString(60),
    authorPrefix: copyString(40),
    fallbackCategoryLabel: copyString(80),
  }),
  guidesHub: z.object({
    badge: copyString(80),
    heading: copyString(160),
    intro: copyString(600),
  }),
  guidePage: z.object({
    badge: copyString(80),
    sidebarHeading: copyString(120),
    sidebarBody: copyString(800),
    featuredBadge: copyString(100),
    picksHeading: copyString(120),
    guidesBreadcrumbLabel: copyString(80),
    tocHeading: copyString(120),
  }),
  footer: z.object({
    disclosureText: longCopyString,
    blurb: copyString(600),
    categoriesHeading: copyString(100),
    guidesHeading: copyString(100),
    legalHeading: copyString(100),
    guidesFallbackLabel: copyString(80),
    aboutLabel: copyString(80),
    contactLabel: copyString(80),
    affiliateLabel: copyString(100),
    privacyLabel: copyString(100),
    termsLabel: copyString(100),
    analyticsSettingsLabel: copyString(80),
    copyrightName: copyString(80),
    rightsLabel: copyString(100),
    priceNote: copyString(400),
  }),
  notFound: z.object({
    heading: copyString(160),
    paragraph: copyString(600),
    homeButtonLabel: copyString(80),
    catalogButtonLabel: copyString(80),
  }),
});

/** Fill only absent site_copy keys from compiled defaults; stored values win. */
export function mergeSiteCopy(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return DEFAULT_SITE_COPY;
  const stored = value as Record<string, unknown>;
  const merge = (defaults: unknown, current: unknown): unknown => {
    if (Array.isArray(defaults)) return current === undefined ? defaults : current;
    if (defaults && typeof defaults === 'object') {
      if (!current || typeof current !== 'object' || Array.isArray(current)) return defaults;
      const currentObj = current as Record<string, unknown>;
      return Object.fromEntries(
        Object.entries(defaults as Record<string, unknown>).map(([key, fallback]) => [
          key,
          currentObj[key] === undefined ? fallback : merge(fallback, currentObj[key]),
        ])
      );
    }
    return current === undefined ? defaults : current;
  };
  return merge(DEFAULT_SITE_COPY, stored);
}

export const siteConfigSchema = z.object({
  announcement: z.object({
    visible: z.boolean(),
    badgeLabel: z.string().trim().min(2).max(60),
    affiliateLabel: z.string().trim().min(2).max(60),
    linkLabel: z.string().trim().min(2).max(60),
    linkHref: safeHrefSchema,
  }),
  hero: z.object({
    badge: z.string().trim().min(2).max(160),
    headlinePrefix: z.string().trim().min(2).max(160),
    headlineHighlight: z.string().trim().min(1).max(160),
    subheadline: z.string().trim().min(10).max(800),
    primaryCta: z.object({
      label: z.string().trim().min(1).max(60),
      href: safeHrefSchema,
    }),
    secondaryCta: z.object({
      label: z.string().trim().min(1).max(60),
      href: safeHrefSchema,
    }),
    stats: z.array(heroStatSchema).min(1).max(4),
    mediaType: z.enum(['gradient', 'image', 'video']).default('video'),
    mediaUrl: optionalString(heroMediaUrlSchema),
    posterUrl: optionalString(heroMediaUrlSchema),
  }),
  categories: z.array(categoryInfoSchema).min(1).max(12),
  /** Disclosure must never be blank; empty legacy rows fall back in the store. */
  affiliateDisclosureText: z
    .string()
    .trim()
    .min(20)
    .max(2000)
    .default(DEFAULT_AFFILIATE_DISCLOSURE_TEXT),
  siteCopy: siteCopySchema.default(DEFAULT_SITE_COPY),
  updatedAt: z.string().optional(),
});

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const calendarDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Use YYYY-MM-DD' })
  .refine(isCalendarDate, { message: 'Use a real calendar date in YYYY-MM-DD' });

export const guideInputSchema = z.object({
  slug: slugSchema,
  title: z.string().trim().min(5).max(200),
  excerpt: z.string().trim().min(10).max(400),
  publishedAt: calendarDateSchema,
  updatedAt: calendarDateSchema,
  author: z.string().trim().min(2).max(80),
  authorRole: z.string().trim().min(2).max(120),
  category: z.enum(PRODUCT_CATEGORY_IDS as [string, ...string[]]),
  coverImage: imageUrlSchema,
  readingTime: z.string().trim().min(2).max(40),
  featuredProducts: z.array(slugSchema).max(6),
  content: z.string().min(20).max(80_000),
}).superRefine((guide, ctx) => {
  if (guide.updatedAt < guide.publishedAt) {
    ctx.addIssue({
      code: 'custom',
      path: ['updatedAt'],
      message: 'Updated date cannot precede published date',
    });
  }
});

export type GuideInput = z.infer<typeof guideInputSchema>;

/** Formats a ZodError into a single actionable sentence. */
export function formatZodError(error: z.ZodError): string {
  return error.issues
    .slice(0, 4)
    .map((issue) => {
      const path = issue.path.join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join(' · ');
}
