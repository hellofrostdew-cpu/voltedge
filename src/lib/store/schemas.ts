import { z } from 'zod';
import { PRODUCT_CATEGORY_IDS } from '@/types/product';
import { VIDEO_HINT, parseVideoUrl } from '@/lib/video';
import { DEFAULT_AFFILIATE_DISCLOSURE_TEXT } from './default-site-config';

const httpsUrl = z
  .string()
  .trim()
  .min(8)
  .max(2000)
  .refine((v) => v.startsWith('https://'), { message: 'Must be an https:// URL' });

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

export const storeOfferSchema = z.object({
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
  originalPrice: z.number().finite().min(0).max(1_000_000).optional(),
  url: httpsUrl,
  inStock: z.boolean(),
  badge: z.enum(['official', 'bestseller', 'fast-ship']).optional(),
  dealTag: optionalString(z.string().trim().min(1).max(48)),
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
  rating: z.number().finite().min(0).max(5),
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
  rating: z.number().finite().min(0).max(5).default(0),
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

export const siteConfigSchema = z.object({
  announcement: z.object({
    visible: z.boolean(),
    primaryText: z.string().trim().min(2).max(120),
    secondaryText: z.string().trim().max(300),
    complianceText: z.string().trim().max(200),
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
  /**
   * Empty is a valid, meaningful value: it hides the storefront notice.
   * Do not use optionalString here — that would turn "" into undefined.
   */
  affiliateDisclosureText: z
    .string()
    .trim()
    .max(2000)
    .default(DEFAULT_AFFILIATE_DISCLOSURE_TEXT),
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
