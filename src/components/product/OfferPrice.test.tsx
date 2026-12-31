import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OfferPrice } from './OfferPrice';

describe('OfferPrice', () => {
  it('renders only the listed price when compare-at is blank', () => {
    const html = renderToStaticMarkup(
      React.createElement(OfferPrice, {
        offer: { price: 119.99 },
        priceClassName: 'price',
      })
    );

    expect(html).toBe('<span class="price">$119.99</span>');
  });

  it('renders the compare-at price struck through, then listed price and calculated saving', () => {
    const html = renderToStaticMarkup(
      React.createElement(OfferPrice, {
        offer: { price: 119.99, compareAtPrice: 149.99 },
        priceClassName: 'price',
      })
    );

    expect(html).toContain('<del');
    expect(html).toContain('line-through');
    expect(html).toContain('$149.99');
    expect(html).toContain('$119.99');
    expect(html).toContain('Save 20%');
    expect(html.indexOf('$149.99')).toBeLessThan(html.indexOf('$119.99'));
    expect(html.indexOf('$119.99')).toBeLessThan(html.indexOf('Save 20%'));
  });

  it('renders no discount for equal, lower, invalid, or unpriced offers', () => {
    for (const offer of [
      { price: 119.99, compareAtPrice: 119.99 },
      { price: 119.99, compareAtPrice: 99.99 },
      { price: 0, compareAtPrice: 149.99 },
      { price: 119.99, compareAtPrice: Number.NaN },
    ]) {
      const html = renderToStaticMarkup(
        React.createElement(OfferPrice, { offer, priceClassName: 'price' })
      );
      expect(html).not.toContain('<del');
      expect(html).not.toContain('Save ');
      expect(html).not.toContain('line-through');
    }
  });
});
