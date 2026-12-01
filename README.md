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
- JSON file store (`data/*.json`, atomic writes with timestamped backups)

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

## Data storage note

`src/lib/store/db.ts` writes to `data/` on the local filesystem. That works on a
local machine, VPS or Docker volume, but **not on read-only serverless
platforms**. A hosted deployment needs a database-backed store behind the same
function signatures.

## Environment variables

See `.env.example`. Never commit `.env.local`; it is git-ignored.
