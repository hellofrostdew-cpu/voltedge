import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { formatRating, RatingStars } from './RatingStars';

describe('formatRating', () => {
  it('shows a saved two-decimal rating exactly', () => {
    expect(formatRating(4.73)).toBe('4.73');
  });

  it('keeps existing one-decimal ratings unchanged', () => {
    expect(formatRating(4.7)).toBe('4.7');
    expect(formatRating(4.8)).toBe('4.8');
    expect(formatRating(5)).toBe('5.0');
  });
});

describe('RatingStars', () => {
  it('renders a two-decimal rating without rounding it to one decimal', () => {
    const html = renderToStaticMarkup(
      React.createElement(RatingStars, { rating: 4.73, reviewCount: 25 })
    );

    expect(html).toContain('4.73');
    expect(html).not.toContain('>4.7<');
    expect(html).toContain('(25)');
  });

  it('renders a one-decimal rating as before', () => {
    const html = renderToStaticMarkup(
      React.createElement(RatingStars, { rating: 4.7, reviewCount: 25 })
    );

    expect(html).toContain('>4.7<');
    expect(html).not.toContain('4.70');
  });
});
