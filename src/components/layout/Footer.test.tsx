import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Footer } from './Footer';
import { DEFAULT_SITE_COPY } from '@/lib/store/default-site-config';
import { DEFAULT_CATEGORIES } from '@/lib/store/defaults';
import type { Guide } from '@/types/guide';

function guide(slug: string, title: string, publishedAt?: string): Guide {
  return {
    slug,
    content: '# Guide',
    headings: [],
    frontmatter: {
      title,
      excerpt: 'Excerpt',
      publishedAt: publishedAt ?? '',
      updatedAt: publishedAt ?? '2026-01-01',
      author: 'Author',
      authorRole: 'Editor',
      category: 'desk-setup',
      coverImage: 'https://cdn.example.com/cover.jpg',
      readingTime: '5 min read',
      featuredProducts: [],
    },
  };
}

function renderFooter(guides: Guide[] = [], siteCopy = DEFAULT_SITE_COPY, categories = DEFAULT_CATEGORIES) {
  return renderToStaticMarkup(
    React.createElement(Footer, { categories, guides, siteCopy })
  );
}

describe('Footer disclosure and copy', () => {
  it('always renders the FTC affiliate disclosure and code-protected legal routes', () => {
    const html = renderFooter();
    expect(html).toContain('FTC Affiliate Disclosure');
    expect(html).toContain(DEFAULT_SITE_COPY.footer.disclosureText);
    expect(html).toContain('href="/legal/affiliate-disclosure"');
    expect(html).toContain('href="/legal/privacy"');
    expect(html).toContain('href="/legal/terms"');
    expect(html).toContain('href="/about"');
    expect(html).toContain('href="/contact"');
    expect(DEFAULT_SITE_COPY.footer.aboutLabel).toBe('About');
    expect(html).toContain('>About</a>');
    expect(html).toContain(DEFAULT_SITE_COPY.footer.contactLabel);
    expect(html).toContain('Analytics settings');
  });

  it('keeps the disclosure even if a fallback copy object has blank disclosure text', () => {
    const blankCopy = {
      ...DEFAULT_SITE_COPY,
      footer: { ...DEFAULT_SITE_COPY.footer, disclosureText: '   ' },
    };
    const html = renderFooter([], blankCopy);
    expect(html).toContain(DEFAULT_SITE_COPY.footer.disclosureText);
  });

  it('uses compiled legal fallback and approved footer copy', () => {
    const html = renderFooter();
    expect(html).toContain('Buying Guides');
    expect(html).toContain('© ' + new Date().getFullYear() + ' VoltEdge.');
    expect(html).toContain(DEFAULT_SITE_COPY.footer.priceNote);
    expect(html).toContain('USB-C hubs and desk accessories');
    expect(html).not.toContain('Thunderbolt 4 workspace gear');
    expect(html).not.toContain('VoltEdge Hardware Lab');
    expect(html).not.toContain('3117636');
    expect(html).not.toContain('Engineering Guides');
  });

  it('derives at most three footer guide links in deterministic order', () => {
    const html = renderFooter([
      guide('c', 'Guide C', '2026-03-01'),
      guide('a', 'Guide A', '2026-05-01'),
      guide('d', 'Guide D'),
      guide('b', 'Guide B', '2026-05-01'),
    ]);
    const links = [...html.matchAll(/href="\/guides\/([^"]+)"/g)].map((match) => match[1]);
    expect(links).toEqual(['a', 'b', 'c']);
    expect(html).not.toContain('href="/guides/d"');
    expect(html).not.toContain('Browse all guides');
  });

  it('falls back to the guides hub link when zero guides exist', () => {
    const html = renderFooter([]);
    expect(html).toContain('href="/guides"');
    expect(html).toContain('Browse all guides');
  });

  it('reflects guide title and slug changes from records without hardcoded titles', () => {
    const html = renderFooter([guide('renamed-slug', 'Renamed Guide', '2026-01-01')]);
    expect(html).toContain('href="/guides/renamed-slug"');
    expect(html).toContain('Renamed Guide');
    expect(html).not.toContain('Best GaN');
  });
});
