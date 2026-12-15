import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProductPrice } from './ProductPrice';

describe('ProductPrice checked date', () => {
  it('renders the store and verification date', () => {
    const html = renderToStaticMarkup(
      React.createElement(ProductPrice, {
        storeName: 'Merchant US',
        priceCheckedAt: '2026-12-15T12:00:00.000Z',
      })
    );

    expect(html).toContain('· Merchant US · checked 15 Dec 2026');
  });

  it('renders nothing for legacy products without a date', () => {
    expect(renderToStaticMarkup(React.createElement(ProductPrice, { storeName: 'Merchant US' }))).toBe(
      ''
    );
  });

  it('renders nothing for invalid dates', () => {
    expect(
      renderToStaticMarkup(
        React.createElement(ProductPrice, {
          storeName: 'Merchant US',
          priceCheckedAt: 'not-a-date',
        })
      )
    ).toBe('');
  });
});
