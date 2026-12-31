import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProductForm } from './ProductForm';

describe('ProductForm pricing and rating fields', () => {
  it('renders the optional compare-at price beside the listed price', () => {
    const html = renderToStaticMarkup(
      React.createElement(ProductForm, {
        product: null,
        onSaved: () => undefined,
        onCancel: () => undefined,
      })
    );

    const listedIndex = html.indexOf('Offer 1 listed price');
    const compareAtIndex = html.indexOf('Offer 1 compare-at price');
    expect(listedIndex).toBeGreaterThan(-1);
    expect(compareAtIndex).toBeGreaterThan(listedIndex);
    expect(html).toContain('Compare-at price (optional, USD)');
  });

  it('allows ratings with up to two decimal places from 0 to 5', () => {
    const html = renderToStaticMarkup(
      React.createElement(ProductForm, {
        product: null,
        onSaved: () => undefined,
        onCancel: () => undefined,
      })
    );

    expect(html).toContain('step="0.01"');
    expect(html).toContain('min="0"');
    expect(html).toContain('max="5"');
  });
});
