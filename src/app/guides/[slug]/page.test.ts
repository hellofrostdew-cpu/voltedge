import { describe, expect, it, vi } from 'vitest';
import { SHARE_IMAGE } from '@/lib/seo';

const mocks = vi.hoisted(() => ({
  getGuideBySlug: vi.fn(),
}));

vi.mock('@/lib/guides', () => ({
  getGuideBySlug: mocks.getGuideBySlug,
}));

describe('guide metadata', () => {
  it('keeps page-specific Open Graph text and adds the shared image', async () => {
    mocks.getGuideBySlug.mockResolvedValue({
      slug: 'test-guide',
      frontmatter: {
        title: 'Test Guide Title',
        excerpt: 'Test guide excerpt.',
        publishedAt: '2026-01-01',
        updatedAt: '2026-01-02',
        author: 'VoltEdge Editorial',
        authorRole: 'Editorial Team',
        category: 'power-charging',
        coverImage: 'https://images.unsplash.com/example.jpg',
        readingTime: '3 min read',
        featuredProducts: [],
      },
      content: '',
      headings: [],
    });

    const { generateMetadata } = await import('./page');
    const metadata = await generateMetadata({ params: Promise.resolve({ slug: 'test-guide' }) });

    expect(metadata.alternates?.canonical).toBe('/guides/test-guide');
    expect(metadata.openGraph).toEqual({
      type: 'article',
      locale: 'en_US',
      siteName: 'VoltEdge',
      url: '/guides/test-guide',
      title: 'Test Guide Title',
      description: 'Test guide excerpt.',
      images: [SHARE_IMAGE],
    });
  });
});
