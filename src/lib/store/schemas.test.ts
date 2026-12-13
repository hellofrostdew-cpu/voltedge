import { describe, expect, it } from 'vitest';
import { imageUrlSchema, safeHrefSchema } from './schemas';

describe('safeHrefSchema', () => {
  it('accepts same-origin paths and http(s) URLs', () => {
    expect(safeHrefSchema.safeParse('/catalog').success).toBe(true);
    expect(safeHrefSchema.safeParse('/legal/privacy').success).toBe(true);
    expect(safeHrefSchema.safeParse('https://example.com/deal').success).toBe(true);
    expect(safeHrefSchema.safeParse('http://example.com').success).toBe(true);
  });

  it('rejects script and protocol-relative URLs', () => {
    expect(safeHrefSchema.safeParse('javascript:alert(1)').success).toBe(false);
    expect(safeHrefSchema.safeParse('data:text/html,hi').success).toBe(false);
    expect(safeHrefSchema.safeParse('//evil.example').success).toBe(false);
    expect(safeHrefSchema.safeParse('').success).toBe(false);
  });
});

describe('siteConfigSchema affiliate disclosure', () => {
  it('falls back to the default text when the field is missing', async () => {
    const { siteConfigSchema } = await import('./schemas');
    const { DEFAULT_AFFILIATE_DISCLOSURE_TEXT, DEFAULT_SITE_CONFIG } = await import(
      './default-site-config'
    );
    const config: Partial<typeof DEFAULT_SITE_CONFIG> = { ...DEFAULT_SITE_CONFIG };
    delete config.affiliateDisclosureText;

    const parsed = siteConfigSchema.parse(config);

    expect(parsed.affiliateDisclosureText).toBe(DEFAULT_AFFILIATE_DISCLOSURE_TEXT);
  });

  it('preserves an empty string so the notice can be hidden', async () => {
    const { siteConfigSchema } = await import('./schemas');
    const { DEFAULT_SITE_CONFIG } = await import('./default-site-config');

    const parsed = siteConfigSchema.parse({
      ...DEFAULT_SITE_CONFIG,
      affiliateDisclosureText: '',
    });

    expect(parsed.affiliateDisclosureText).toBe('');
  });

  it('trims whitespace-only input to an empty string', async () => {
    const { siteConfigSchema } = await import('./schemas');
    const { DEFAULT_SITE_CONFIG } = await import('./default-site-config');

    const parsed = siteConfigSchema.parse({
      ...DEFAULT_SITE_CONFIG,
      affiliateDisclosureText: '   ',
    });

    expect(parsed.affiliateDisclosureText).toBe('');
  });
});

describe('imageUrlSchema', () => {
  it('accepts https URLs and single-slash paths', () => {
    expect(imageUrlSchema.safeParse('https://cdn.example.com/a.jpg').success).toBe(true);
    expect(imageUrlSchema.safeParse('/images/a.jpg').success).toBe(true);
  });

  it('rejects protocol-relative paths and non-https URLs', () => {
    expect(imageUrlSchema.safeParse('//evil.example/a.jpg').success).toBe(false);
    expect(imageUrlSchema.safeParse('http://cdn.example.com/a.jpg').success).toBe(false);
    expect(imageUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
  });
});

describe('productDraftSchema', () => {
  it('saves incomplete products for review without weakening published validation', async () => {
    const { productDraftSchema, productSchema } = await import('./schemas');
    const incomplete = {
      id: 'prod-draft',
      slug: 'incomplete-product',
      name: 'Incomplete product',
      category: 'power-charging',
      reviewStatus: 'needs_review',
    };

    expect(productDraftSchema.safeParse(incomplete).success).toBe(true);
    expect(productSchema.safeParse(incomplete).success).toBe(false);
  });

  it('still validates fields that are present on a draft', async () => {
    const { productDraftSchema } = await import('./schemas');
    expect(
      productDraftSchema.safeParse({
        id: 'prod-draft',
        slug: 'incomplete-product',
        name: 'Incomplete product',
        category: 'power-charging',
        images: ['javascript:alert(1)'],
      }).success
    ).toBe(false);
  });
});


describe('guideInputSchema calendar dates', () => {
  it('accepts real dates, rejects impossible dates and invalid chronology', async () => {
    const { guideInputSchema } = await import('./schemas');
    const valid = {
      slug: 'test-guide',
      title: 'Test guide title',
      excerpt: 'A sufficiently long test excerpt.',
      publishedAt: '2026-12-10',
      updatedAt: '2026-12-10',
      author: 'Editor',
      authorRole: 'Editor',
      category: 'desk-setup',
      coverImage: 'https://example.com/cover.jpg',
      readingTime: '5 min read',
      featuredProducts: [],
      content: 'A sufficiently long test content body.',
    };

    expect(guideInputSchema.safeParse(valid).success).toBe(true);
    expect(guideInputSchema.safeParse({ ...valid, updatedAt: '2024-02-29' }).success).toBe(false);
    expect(guideInputSchema.safeParse({ ...valid, updatedAt: '2026-02-30' }).success).toBe(false);
    expect(guideInputSchema.safeParse({ ...valid, updatedAt: '2026-99-99' }).success).toBe(false);
    expect(guideInputSchema.safeParse({ ...valid, updatedAt: '2026-12-09' }).success).toBe(false);
    expect(
      guideInputSchema.safeParse({
        ...valid,
        publishedAt: '2024-02-29',
        updatedAt: '2024-02-29',
      }).success
    ).toBe(true);
  });
});
