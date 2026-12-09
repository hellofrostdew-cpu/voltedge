/**
 * Locale configuration — the single source of truth for i18n.
 *
 * Adding a language later means:
 *   1. add the code to `Locale` and `ACTIVE_LOCALES`,
 *   2. add a `messages/<locale>.json` dictionary,
 *   3. add translation rows in the database,
 *   4. enable the route prefix (`/es`, `/de`).
 *
 * Nothing here changes runtime behaviour today: English is the only active
 * locale.
 */
export type Locale = 'en' | 'es' | 'de';

export const DEFAULT_LOCALE: Locale = 'en';

/** Locales that are actually served. Keep this in sync with routing. */
export const ACTIVE_LOCALES: readonly Locale[] = ['en'];

export const LOCALE_DIRECTION: Record<Locale, 'ltr' | 'rtl'> = {
  en: 'ltr',
  es: 'ltr',
  de: 'ltr',
};

export function isActiveLocale(value: unknown): value is Locale {
  return (
    typeof value === 'string' &&
    (ACTIVE_LOCALES as readonly string[]).includes(value)
  );
}

/**
 * `hreflang` map for a path. Only active locales are emitted, so we never
 * advertise a translation that does not exist yet.
 */
export function languageAlternates(path: string): Record<string, string> {
  return Object.fromEntries(ACTIVE_LOCALES.map((locale) => [locale, path]));
}

/** Default currency used by the affiliate catalogue. */
export const DEFAULT_CURRENCY = 'USD';
