# VoltEdge

Affiliate deals site for tech gadgets, built with Next.js (App Router) and a
local admin CMS.

## Features

- Public catalog, product pages, buying guides and category browsing.
- Admin console (`/admin`) with session auth, product CRUD, site content,
  guides and an Awin deep-link builder.
- "Quick Import": paste an AliExpress/Awin/Shopify product URL and auto-fill
  title, slug, price, specs, gallery and offer from structured page data.
- Awin tracking helpers (publisher `3117636`).

## Stack

- Next.js 15 (App Router), React 19, TypeScript
- Tailwind CSS
- Zod for validation
- Supabase Postgres (server-side via the PostgREST API, no DB SDK shipped to the browser)

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

Open http://localhost:3000. Admin login is at `/admin/login` and is guarded by
`ADMIN_PASSWORD` / `ADMIN_SESSION_SECRET` from `.env.local`.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run start` | Run the production build |
| `npm run lint` | Lint |
| `npm run typecheck` | `tsc --noEmit` |

## Data storage

Content lives in Supabase Postgres. Run `supabase/schema.sql` once in the
Supabase SQL Editor to create the tables and apply the inline seed data (that
seed was generated from `data/products.json`, `data/site-config.json`,
`content/guides/*.md` and `data/guide-views.json`).
Then set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.

`src/lib/store/db.ts` talks to Supabase's PostgREST API directly (no SDK) and
runs on the Edge runtime. The `data/*.json` files are kept only as the seed
source; they are no longer read at runtime.

Without Supabase credentials the app still starts and serves the compiled-in
default catalogue/copy, but every admin save fails with a clear 503.

## Environment variables

See `.env.example`. Never commit `.env.local`; it is git-ignored.
