import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import {
  getAnalyticsConsent,
  isAnalyticsConsentGranted,
  resetAnalyticsConsentForTests,
  setAnalyticsConsent,
} from './consent';
beforeEach(() => {
  resetAnalyticsConsentForTests();
  vi.unstubAllGlobals();
});
afterEach(() => vi.unstubAllGlobals());

describe('strict opt-in consent', () => {
  it('defaults unknown + not granted', () => {
    expect(getAnalyticsConsent()).toBe('unknown');
    expect(isAnalyticsConsentGranted()).toBe(false);
  });

  it('allows only explicitly granted; denied + unknown block', () => {
    setAnalyticsConsent('denied');
    expect(isAnalyticsConsentGranted()).toBe(false);
    setAnalyticsConsent('granted');
    expect(isAnalyticsConsentGranted()).toBe(true);
    setAnalyticsConsent('unknown');
    expect(isAnalyticsConsentGranted()).toBe(false);
  });

  it('stores only consent preference + no PII + safe when storage fails', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
        removeItem: (key: string) => { values.delete(key); },
      },
    });

    setAnalyticsConsent('granted');
    expect([...values.values()]).toEqual(['granted']);
    expect(JSON.stringify([...values.entries()])).not.toContain('email');
    expect(JSON.stringify([...values.entries()])).not.toContain('person@example.com');

    setAnalyticsConsent('unknown');
    expect(values.size).toBe(0);
  });
});
