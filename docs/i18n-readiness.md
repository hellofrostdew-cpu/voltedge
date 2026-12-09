# i18n readiness

The site is **English-only today** but the plumbing is prepared so a second
locale is an additive change, not a rewrite.

## What is already in place

- `src/lib/i18n/config.ts` — the single source of truth for locales, direction
  and the default currency.
- `src/lib/i18n/format.ts` — locale-aware `formatCurrency` / `formatDate`.
- `src/lib/utils.ts#formatPrice` delegates to the i18n formatter (English output
  is unchanged).
- `<html lang dir>` is driven by the config in the root layout, the 404 document
  and the global error boundary.
- Product, guide and list metadata emit `hreflang` alternates for **active**
  locales only, so no dead translations are advertised.

## What is intentionally not done yet

- UI copy is still inline English. Extracting ~60 files now would add risk with
  no user-visible benefit. When the first locale ships, move strings into
  `messages/<locale>.json` and wrap components with the translator.
- The database stores one language per row. See the migration plan below.
- There is no locale prefix in the URL yet.

## Adding a locale (checklist)

1. Add the code to `Locale` and `ACTIVE_LOCALES` in `src/lib/i18n/config.ts`.
2. Add `messages/<locale>.json` and a `next-intl` provider.
3. Enable `localePrefix: 'as-needed'` so English stays at `/` and the new locale
   lives at `/<locale>`.
4. Translate the database content (below).
5. Add the font (e.g. Noto Sans for Latin/German, IBM Plex Sans Arabic for RTL).
6. Add the locale to `sitemap.ts` and metadata alternates.

## Database design for translations

Keep the canonical row in the existing tables as the source of truth, and add
translation tables keyed by `(locale, slug)`:

```sql
create table public.product_translations (
  product_id text not null references public.products(id) on delete cascade,
  locale     text not null,
  slug       text not null,
  name       text not null,
  short_description text not null default '',
  description       text not null default '',
  specs      jsonb not null default '[]'::jsonb,
  primary key (product_id, locale),
  unique (locale, slug)
);

create table public.guide_translations (
  guide_slug text not null references public.guides(slug) on delete cascade,
  locale     text not null,
  slug       text not null,
  title      text not null,
  excerpt    text not null default '',
  content    text not null default '',
  primary key (guide_slug, locale),
  unique (locale, slug)
);

alter table public.site_config
  add column locale text not null default 'en';
```

Why separate tables instead of JSONB columns:

- per-locale unique slugs (better SEO),
- partial translation is visible per field,
- RLS can expose only translated rows,
- the existing English columns keep working until every locale is ready.
