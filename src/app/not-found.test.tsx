import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import NotFound from './not-found';
import { SiteConfigProvider } from '@/components/providers/SiteConfigProvider';
import { DEFAULT_AFFILIATE_DISCLOSURE_TEXT, DEFAULT_SITE_CONFIG, DEFAULT_SITE_COPY } from '@/lib/store/default-site-config';
import type { SiteCopy } from '@/types/site-config';

function Wrap({ siteCopy }: { siteCopy: SiteCopy }) {
  return (
    <SiteConfigProvider
      categories={DEFAULT_SITE_CONFIG.categories}
      affiliateDisclosureText={DEFAULT_AFFILIATE_DISCLOSURE_TEXT}
      siteCopy={siteCopy}
    >
      <NotFound />
    </SiteConfigProvider>
  );
}

function renderNotFound(siteCopy = DEFAULT_SITE_COPY): string {
  return renderToStaticMarkup(<Wrap siteCopy={siteCopy} />);
}

describe('404 page copy', () => {
  it('uses honest, editable copy with home and catalog buttons', () => {
    const html = renderNotFound();
    expect(html).toContain('404 — Page Not Found');
    expect(html).toContain('The page you requested could not be found.');
    expect(html).toContain('Back to Home');
    expect(html).toContain('Browse the Catalog');
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/catalog"');
    expect(html).not.toContain('Hardware Node');
    expect(html).not.toContain('2026 hardware revision');
    expect(html).not.toContain('Return to Smart Tech Catalog');
  });

  it('reflects stored site_copy values', () => {
    const html = renderNotFound({
      ...DEFAULT_SITE_COPY,
      notFound: {
        heading: 'Custom 404 Heading',
        paragraph: 'Custom 404 paragraph.',
        homeButtonLabel: 'Custom Home',
        catalogButtonLabel: 'Custom Catalog',
      },
    });
    expect(html).toContain('Custom 404 Heading');
    expect(html).toContain('Custom 404 paragraph.');
    expect(html).toContain('Custom Home');
    expect(html).toContain('Custom Catalog');
  });
});
