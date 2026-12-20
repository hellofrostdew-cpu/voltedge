import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import AboutPage, { metadata } from './page';

function render(): string {
  return renderToStaticMarkup(createElement(AboutPage));
}

describe('about page', () => {
  it('uses the approved title, description, canonical and indexing metadata', () => {
    expect(metadata.title).toEqual({
      absolute: 'About VoltEdge | Curated Tech Deals and Buying Guides',
    });
    expect(metadata.description).toBe(
      'Learn how VoltEdge selects tech products, checks listing details and prices, and explains its affiliate links.'
    );
    expect(metadata.alternates?.canonical).toBe('/about');
    expect(metadata.robots).toEqual({ index: true, follow: true });
  });

  it('renders the approved H1, sections and listing checks', () => {
    const html = render();
    expect(html).toContain('>About VoltEdge</h1>');
    expect(html).toContain('What VoltEdge does');
    expect(html).toContain('How products are selected');
    expect(html).toContain('The exact product and variant');
    expect(html).toContain('Rating and review count when the retailer provides them');
    expect(html).toContain('Prices and availability');
    expect(html).toContain('Affiliate disclosure');
    expect(html).toContain('Buying guides');
    expect(html).toContain('Corrections');
  });

  it('links to the catalog, guides, affiliate disclosure and contact page', () => {
    const html = render();
    expect(html).toContain('href="/catalog"');
    expect(html).toContain('href="/guides"');
    expect(html).toContain('href="/legal/affiliate-disclosure"');
    expect(html).toContain('href="/contact"');
    expect(html).toContain('Read the full');
    expect(html).toContain('Browse the');
    expect(html).toContain('or read the');
  });

  it('does not render the removed related pages block', () => {
    const html = render();
    expect(html).not.toContain('Related pages');
  });

  it('does not claim hands-on testing or guaranteed prices', () => {
    const html = render();
    expect(html).toContain('does not claim to have physically');
    expect(html).not.toContain('we tested');
    expect(html).not.toContain('guaranteed price');
  });
});
