import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Metadata } from 'next';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/font/google', () => ({
  Inter: () => ({ className: 'inter' }),
}));

import { metadata as homeMetadata } from './page';
import { metadata as rootMetadata } from './layout';
import { metadata as catalogMetadata } from './catalog/page';
import { metadata as guidesMetadata } from './guides/page';
import { metadata as aboutMetadata } from './about/page';
import { metadata as contactMetadata } from './contact/page';
import { metadata as privacyMetadata } from './legal/privacy/page';
import { metadata as termsMetadata } from './legal/terms/page';
import { metadata as affiliateDisclosureMetadata } from './legal/affiliate-disclosure/page';
import { HomeRootUrlTags } from '@/components/seo/HomeRootUrlTags';
import {
  DEFAULT_OG_DESCRIPTION,
  DEFAULT_OG_TITLE,
  getHomeCanonicalUrl,
  SHARE_IMAGE,
  SHARE_IMAGE_PATH,
} from '@/lib/seo';

function expectOpenGraph(
  metadata: Metadata,
  expected: { title: string; description: string; url: string }
): void {
  expect(metadata.openGraph?.title).toBe(expected.title);
  expect(metadata.openGraph?.description).toBe(expected.description);
  expect(metadata.openGraph?.url).toBe(expected.url);
  expect(metadata.openGraph?.images).toEqual([SHARE_IMAGE]);
}

describe('site-wide share metadata', () => {
  it('emits the shared 1200x630 Open Graph image and summary_large_image Twitter card', () => {
    expect(rootMetadata.openGraph?.images).toEqual([SHARE_IMAGE]);
    const twitter = rootMetadata.twitter as { card?: string; images?: unknown } | undefined;
    expect(twitter?.card).toBe('summary_large_image');
    expect(twitter?.images).toEqual([expect.objectContaining({ url: SHARE_IMAGE_PATH })]);
  });

  it('points at an existing 1200x630 PNG file', () => {
    const file = readFileSync(join(process.cwd(), 'public', SHARE_IMAGE_PATH));
    expect(file.subarray(1, 4).toString('ascii')).toBe('PNG');
    expect(file.readUInt32BE(16)).toBe(1200);
    expect(file.readUInt32BE(20)).toBe(630);
  });
});

describe('homepage metadata', () => {
  it('emits the exact root canonical, hreflang and og:url with trailing slash', () => {
    const url = getHomeCanonicalUrl();
    expect(url).toBe('https://voltedge-dy4.pages.dev/');

    const html = renderToStaticMarkup(createElement(HomeRootUrlTags));
    expect(html).toContain(`<link rel="canonical" href="${url}"/>`);
    expect(html).toContain(`<link rel="alternate" hrefLang="en" href="${url}"/>`);
    expect(html).toContain(`<meta property="og:url" content="${url}"/>`);
  });

  it('keeps the homepage Open Graph text and shared image', () => {
    expect(homeMetadata.openGraph?.title).toBe(DEFAULT_OG_TITLE);
    expect(homeMetadata.openGraph?.description).toBe(DEFAULT_OG_DESCRIPTION);
    expect(homeMetadata.openGraph?.images).toEqual([SHARE_IMAGE]);
  });
});

describe('per-page Open Graph text matches existing titles, descriptions and canonicals', () => {
  it('catalog', () => {
    expect(catalogMetadata.alternates?.canonical).toBe('/catalog');
    expectOpenGraph(catalogMetadata, {
      title: 'Curated Tech Deals Catalog — GaN Chargers, Qi2 & Desk Gear',
      description:
        'Filter curated GaN chargers, Qi2 MagSafe stations, monitor light bars, and Thunderbolt 4 docks by listed specifications, with checked prices and check dates.',
      url: '/catalog',
    });
  });

  it('guides index', () => {
    expect(guidesMetadata.alternates?.canonical).toBe('/guides');
    expectOpenGraph(guidesMetadata, {
      title: 'Buying Guides — Chargers, MagSafe, Docks & Desk Gear',
      description:
        'Compare specifications, compatibility requirements, and buying criteria for GaN chargers, Qi2 MagSafe docks, cables, monitors, and desk gear.',
      url: '/guides',
    });
  });

  it('about', () => {
    expect(aboutMetadata.alternates?.canonical).toBe('/about');
    expectOpenGraph(aboutMetadata, {
      title: 'About VoltEdge | Curated Tech Deals and Buying Guides',
      description:
        'Learn how VoltEdge selects tech products, checks listing details and prices, and explains its affiliate links.',
      url: '/about',
    });
  });

  it('contact', () => {
    expect(contactMetadata.alternates?.canonical).toBe('/contact');
    expectOpenGraph(contactMetadata, {
      title: 'Contact VoltEdge | Corrections, Feedback and Business Inquiries',
      description:
        'Contact VoltEdge about product corrections, broken links, privacy questions, feedback, or relevant business inquiries.',
      url: '/contact',
    });
  });
});

describe('legal page canonicals and Open Graph', () => {
  const cases = [
    {
      name: 'privacy',
      metadata: privacyMetadata,
      path: '/legal/privacy',
      title: 'Privacy & Cookie Policy',
      description: 'Privacy and third-party affiliate tracking cookie policy for VoltEdge.',
    },
    {
      name: 'terms',
      metadata: termsMetadata,
      path: '/legal/terms',
      title: 'Terms of Service',
      description: 'Terms of service and pricing disclaimer for VoltEdge.',
    },
    {
      name: 'affiliate disclosure',
      metadata: affiliateDisclosureMetadata,
      path: '/legal/affiliate-disclosure',
      title: 'FTC Affiliate Disclosure',
      description: 'Full FTC affiliate compliance and monetization disclosure for VoltEdge.',
    },
  ];

  for (const { name, metadata, path, title, description } of cases) {
    it(`${name} keeps its title/description and adds canonical, hreflang and Open Graph`, () => {
      expect(metadata.title).toBe(title);
      expect(metadata.description).toBe(description);
      expect(metadata.alternates?.canonical).toBe(path);
      expect(metadata.alternates?.languages).toEqual({ en: path });
      expectOpenGraph(metadata, { title, description, url: path });
    });
  }
});
