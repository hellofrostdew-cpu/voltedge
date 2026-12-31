import { describe, expect, it } from 'vitest';
import {
  imageUrlSchema,
  productSchema,
  safeHrefSchema,
  storeOfferSchema,
} from './schemas';

function validOffer(overrides: Record<string, unknown> = {}) {
  return {
    storeName: 'Merchant US',
    network: 'direct',
    price: 119.99,
    url: 'https://merchant.example/product',
    inStock: true,
    ...overrides,
  };
}

describe('storeOfferSchema compare-at price', () => {
  it('accepts a blank compare-at price', () => {
    expect(storeOfferSchema.safeParse(validOffer()).success).toBe(true);
    expect(storeOfferSchema.safeParse(validOffer({ compareAtPrice: undefined })).success).toBe(true);
  });

  it('accepts a compare-at price above the listed price', () => {
    expect(storeOfferSchema.safeParse(validOffer({ compareAtPrice: 149.99 })).success).toBe(true);
  });

  it('rejects equal or lower compare-at prices with a clear message', () => {
    for (const compareAtPrice of [119.99, 99.99]) {
      const result = storeOfferSchema.safeParse(validOffer({ compareAtPrice }));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          'Compare-at price must be greater than the listed price.'
        );
      }
    }
  });

  it('rejects a compare-at price when the offer has no positive listed price', () => {
    const result = storeOfferSchema.safeParse(validOffer({ price: 0, compareAtPrice: 149.99 }));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        'Add a listed price before adding a compare-at price.'
      );
    }
  });
});

describe('productSchema rating precision', () => {
  it('accepts one- and two-decimal ratings from 0 through 5', () => {
    for (const rating of [0, 4.7, 4.73, 4.8, 5]) {
      expect(productSchema.shape.rating.safeParse(rating).success).toBe(true);
    }
  });

  it('rejects ratings with more than two decimal places', () => {
    const result = productSchema.shape.rating.safeParse(4.733);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe('Rating can have at most two decimal places');
    }
  });

  it('still rejects ratings outside the 0 to 5 range', () => {
    for (const rating of [-0.01, 5.01]) {
      expect(productSchema.shape.rating.safeParse(rating).success).toBe(false);
    }
  });
});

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

  it('rejects an empty string so the disclosure cannot be hidden', async () => {
    const { siteConfigSchema } = await import('./schemas');
    const { DEFAULT_SITE_CONFIG } = await import('./default-site-config');

    expect(
      siteConfigSchema.safeParse({
        ...DEFAULT_SITE_CONFIG,
        affiliateDisclosureText: '',
      }).success
    ).toBe(false);
  });

  it('rejects whitespace-only input', async () => {
    const { siteConfigSchema } = await import('./schemas');
    const { DEFAULT_SITE_CONFIG } = await import('./default-site-config');

    expect(
      siteConfigSchema.safeParse({
        ...DEFAULT_SITE_CONFIG,
        affiliateDisclosureText: '   ',
      }).success
    ).toBe(false);
  });
});

describe('siteCopySchema and announcement Option B', () => {
  it('fills absent site_copy keys from compiled defaults while keeping stored values', async () => {
    const { mergeSiteCopy, siteCopySchema } = await import('./schemas');
    const { DEFAULT_SITE_COPY } = await import('./default-site-config');

    const merged = mergeSiteCopy({
      footer: { copyrightName: 'Custom Name' },
      notFound: { heading: 'Custom 404' },
    });
    const parsed = siteCopySchema.parse(merged);

    expect(parsed.footer.copyrightName).toBe('Custom Name');
    expect(parsed.footer.disclosureText).toBe(DEFAULT_SITE_COPY.footer.disclosureText);
    expect(parsed.notFound.heading).toBe('Custom 404');
    expect(parsed.home.trust.items).toHaveLength(4);
    expect(mergeSiteCopy('bad')).toEqual(DEFAULT_SITE_COPY);
  });

  it('rejects blank required copy fields and empty trust arrays', async () => {
    const { DEFAULT_SITE_COPY } = await import('./default-site-config');
    const { siteCopySchema } = await import('./schemas');

    expect(
      siteCopySchema.safeParse({
        ...DEFAULT_SITE_COPY,
        footer: { ...DEFAULT_SITE_COPY.footer, disclosureText: '' },
      }).success
    ).toBe(false);
    expect(
      siteCopySchema.safeParse({
        ...DEFAULT_SITE_COPY,
        home: { ...DEFAULT_SITE_COPY.home, trust: { items: [] } },
      }).success
    ).toBe(false);
  });

  it('accepts only the new announcement fields and rejects retired strings', async () => {
    const { DEFAULT_SITE_CONFIG } = await import('./default-site-config');
    const { siteConfigSchema } = await import('./schemas');

    const parsed = siteConfigSchema.parse(DEFAULT_SITE_CONFIG);
    expect(parsed.announcement.badgeLabel).toBe('Curated');
    expect(parsed.announcement.affiliateLabel).toBe('Awin Affiliate');
    expect(parsed.announcement.linkLabel).toBe('Affiliate Disclosure');
    expect(parsed.announcement.linkHref).toBe('/legal/affiliate-disclosure');
    expect('primaryText' in parsed.announcement).toBe(false);
    const withRetiredField = siteConfigSchema.parse({
      ...DEFAULT_SITE_CONFIG,
      announcement: {
        ...DEFAULT_SITE_CONFIG.announcement,
        primaryText: 'Old field',
        secondaryText: 'Old secondary',
        complianceText: 'Old compliance',
      },
    });
    expect('primaryText' in withRetiredField.announcement).toBe(false);
    expect('secondaryText' in withRetiredField.announcement).toBe(false);
    expect('complianceText' in withRetiredField.announcement).toBe(false);
    expect(
      siteConfigSchema.safeParse({
        ...DEFAULT_SITE_CONFIG,
        announcement: {
          visible: true,
          badgeLabel: '',
          affiliateLabel: 'Awin Affiliate',
          linkLabel: 'Affiliate Disclosure',
          linkHref: '/legal/affiliate-disclosure',
        },
      }).success
    ).toBe(false);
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
