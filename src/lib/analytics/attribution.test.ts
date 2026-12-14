import { describe, expect, it } from 'vitest';
import {
  ANALYTICS_TRAFFIC_SOURCES,
  classifyTrafficSource,
  isAnalyticsTrafficSource,
  normalizeCountry,
} from './attribution';

describe('normalizeCountry', () => {
  it('accepts and uppercases ISO-3166 alpha-2 codes', () => {
    expect(normalizeCountry('us')).toBe('US');
    expect(normalizeCountry(' de ')).toBe('DE');
    expect(normalizeCountry('GB')).toBe('GB');
  });

  it('rejects anything that is not a two-letter country code', () => {
    expect(normalizeCountry('USA')).toBe('unknown');
    expect(normalizeCountry('California')).toBe('unknown');
    expect(normalizeCountry('T1')).toBe('unknown');
    expect(normalizeCountry('')).toBe('unknown');
    expect(normalizeCountry(null)).toBe('unknown');
    expect(normalizeCountry(undefined)).toBe('unknown');
    expect(normalizeCountry(42)).toBe('unknown');
  });
});

describe('isAnalyticsTrafficSource', () => {
  it('accepts only the closed category set', () => {
    for (const value of ANALYTICS_TRAFFIC_SOURCES) {
      expect(isAnalyticsTrafficSource(value)).toBe(true);
    }
    expect(isAnalyticsTrafficSource('google.com')).toBe(false);
    expect(isAnalyticsTrafficSource('bing')).toBe(false);
    expect(isAnalyticsTrafficSource(null)).toBe(false);
  });
});

describe('classifyTrafficSource', () => {
  it('gives utm_source priority over the referrer', () => {
    expect(classifyTrafficSource({ utmSource: 'pinterest' })).toBe('pinterest');
    expect(classifyTrafficSource({ utmSource: 'google' })).toBe('google');
    expect(
      classifyTrafficSource({ utmSource: 'google', referrerHost: 'pinterest.com' })
    ).toBe('google');
    expect(
      classifyTrafficSource({ utmSource: 'pinterest', referrerHost: 'google.com' })
    ).toBe('pinterest');
    expect(classifyTrafficSource({ utmSource: 'newsletter', referrerHost: 'google.com' })).toBe(
      'other'
    );
    expect(classifyTrafficSource({ utmSource: 'google_cpc' })).toBe('google');
    expect(classifyTrafficSource({ utmSource: 'pinterest-paid' })).toBe('pinterest');
    expect(classifyTrafficSource({ utmSource: 'direct' })).toBe('direct');
  });

  it('maps known referrer domains', () => {
    expect(classifyTrafficSource({ referrerHost: 'www.google.com' })).toBe('google');
    expect(classifyTrafficSource({ referrerHost: 'google.co.uk' })).toBe('google');
    expect(classifyTrafficSource({ referrerHost: 'news.google.com' })).toBe('google');
    expect(classifyTrafficSource({ referrerHost: 'pinterest.com' })).toBe('pinterest');
    expect(classifyTrafficSource({ referrerHost: 'www.pinterest.co.uk' })).toBe('pinterest');
  });

  it('treats empty or same-origin referrers as direct', () => {
    expect(classifyTrafficSource({})).toBe('direct');
    expect(classifyTrafficSource({ referrerHost: '' })).toBe('direct');
    expect(
      classifyTrafficSource({
        referrerHost: 'www.voltedge.example',
        siteHost: 'voltedge.example',
      })
    ).toBe('direct');
    expect(
      classifyTrafficSource({
        referrerHost: 'voltedge.example',
        siteHost: 'www.voltedge.example',
      })
    ).toBe('direct');
  });

  it('maps everything else to other', () => {
    expect(classifyTrafficSource({ referrerHost: 'news.ycombinator.com' })).toBe('other');
    expect(classifyTrafficSource({ referrerHost: 'notgoogle.com' })).toBe('other');
    expect(classifyTrafficSource({ referrerHost: 'fake-google.com' })).toBe('other');
  });

  it('never leaks the raw host as a category', () => {
    const category = classifyTrafficSource({ referrerHost: 'example.com/path?q=1' });
    expect(category).toBe('other');
    expect(category).not.toContain('example');
  });
});
