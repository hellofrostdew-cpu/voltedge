# Cloudflare Analytics Engine — production runbook

**Status:** live (December 2026). Strict opt-in, first-party, cookie-less.
**Scope:** production site `https://voltedge-dy4.pages.dev` → dedicated ingest
Worker → dataset `voltedge_prod`.

Related: `docs/cloudflare-analytics-engine-test.md` (isolated test environment).

---

## 1. Architecture

```text
Browser (consent = granted)
  └─ POST /api/analytics            (same origin, Pages Function)
       └─ validates consent + origin + rate limit + eventId dedup
       └─ validates + sanitizes the event again
       └─ POST $ANALYTICS_UPSTREAM_URL          (Bearer $ANALYTICS_UPSTREAM_TOKEN)
            └─ voltedge-analytics-ingest-prod  (Worker, /ingest)
                 └─ auth, size, schema, PII re-validation
                 └─ ANALYTICS.writeDataPoint()  → dataset voltedge_prod
```

- The Pages project has **no** Analytics Engine binding. The Worker owns it.
- One write per accepted event. No retry, no replay, no backfill.
- `GET /health` on the Worker is liveness only and never writes.

---

## 2. Environments (must stay separate)

| | Test | Production |
|---|---|---|
| Worker | `voltedge-analytics-ingest-test` | `voltedge-analytics-ingest-prod` |
| Dataset | `voltedge_test` | `voltedge_prod` |
| Pages project | `voltedge-analytics-test` | `voltedge` |
| Ingest secret | test-only value | separate value, never reused |
| Deploy | `npx wrangler deploy` | `npx wrangler deploy --env production` |

Config lives in `workers/voltedge-analytics-ingest/wrangler.toml`
(`[env.production]` selects the production name + dataset).

Never point production at `voltedge_test`, and never send synthetic production
events. Test events belong to `voltedge_test` only.

---

## 3. Secrets and variables (names only — never commit values)

Worker (per environment):

```text
ANALYTICS_INGEST_TOKEN   wrangler secret; fail-closed when unset/empty
```

Pages (`voltedge` → Settings → Variables and Secrets → **Production**):

```text
ANALYTICS_UPSTREAM_URL     https://voltedge-analytics-ingest-prod.<subdomain>.workers.dev/ingest
ANALYTICS_UPSTREAM_TOKEN   Secret; must byte-for-byte equal the Worker secret
```

Notes:

- `route.ts` trims the token, but the Worker compares exact bytes. Avoid trailing
  spaces/newlines when pasting.
- Do **not** set `ANALYTICS_ENGINE_BINDING` or an `ANALYTICS` binding on Pages.
- `NEXT_PUBLIC_CF_ANALYTICS_TOKEN` was removed and Cloudflare Web Analytics was
  disabled, so the only analytics is consent-gated Analytics Engine.

---

## 4. Consent

- Default is `unknown`. No event is sent before an explicit `granted`.
- Preference key: `ve_analytics_consent` (`granted` | `denied`); stored locally
  only, never sent to the server.
- Withdrawal stops future events; nothing is replayed or backfilled.
- `src/components/analytics/ConsentBanner.tsx` renders the choice.
  `AnalyticsSettingsLink` (footer) reopens it.
- The HTTP provider is activated once at client module scope by
  `AnalyticsProviderBootstrap.tsx`; without that, events are dropped as
  `droppedDisabled` (this was a real bug, fixed in `cd7dc71`).
- Approved events: `affiliate_click`, `product_view`, `guide_view`,
  `search_query`, `search_no_results`, `cta_click`.
  `faq_open` stays unwired until a real accordion exists.

---

## 5. Deploy

> **Temporary schema transition compatibility (v2 rollout):** the Ingest Worker
> currently accepts **both schema v1 and v2** events so deploys never drop events
> while Pages is still on v1 or building. v2 rows use `double1 = 2` with
> `blob3 = trafficSource` / `blob6 = country`; v1 rows keep their original mapping
> (`double1 = 1`, `blob3 = eventTime`, `blob6 = pageCurrency`) and are read as
> `unknown` by the dashboard/SQL. This dual-schema acceptance is **temporary**:
> tighten the Worker to v2-only after **24–48 hours of clean v2 traffic**.

```bash
cd workers/voltedge-analytics-ingest

# preflight: must show voltedge_prod
npx wrangler deploy --env production --dry-run

# deploy
npx wrangler deploy --env production

# secret (new random value per environment)
openssl rand -hex 32
printf '%s' '<PROD_TOKEN>' | npx wrangler secret put ANALYTICS_INGEST_TOKEN --env production
```

Then set the two Pages production variables and trigger a new deployment.
Environment variables are applied per deployment.

---

## 6. Verify

```bash
curl -s -o /dev/null -w 'health: %{http_code}\n' \
  https://voltedge-analytics-ingest-prod.<subdomain>.workers.dev/health

curl -s -o /dev/null -w 'no-auth: %{http_code}\n' -X POST \
  https://voltedge-analytics-ingest-prod.<subdomain>.workers.dev/ingest \
  -H 'Content-Type: application/json' -d '{}'
```

Expected: `200`, `403`.

SQL (read-only, after a genuine consented visit — not a synthetic event):

```sql
SHOW TABLES;

SELECT blob1 AS eventName, count() AS events, COUNT(DISTINCT blob2) AS uniqueIds
FROM voltedge_prod
WHERE timestamp >= NOW() - INTERVAL '30' MINUTE
GROUP BY eventName
ORDER BY eventName;
```

`voltedge_prod` is created automatically on the first write. Ingestion can lag
60–180 seconds; an empty result immediately after the first event is normal.

### Admin dashboard (`/admin/analytics`)

The dashboard reads the same dataset through the SQL API and needs its own
read-only token — never reuse `ANALYTICS_INGEST_TOKEN` or a Wrangler OAuth token.

1. Cloudflare dashboard → **My Profile → API Tokens → Create Token → Custom token**.
   - Permission: **Account → Account Analytics → Read**.
   - Account resources: include the VoltEdge account.
2. Add these to the `voltedge` Pages project (**Production** and **Preview**):
   - `CLOUDFLARE_ACCOUNT_ID` — plain text, the 32-character account ID.
   - `CLOUDFLARE_ANALYTICS_API_TOKEN` — secret, the token from step 1.
   - `CLOUDFLARE_ANALYTICS_DATASET` — optional, defaults to `voltedge_prod`.
3. Redeploy: environment variables are applied per deployment.
4. Sign in to `/admin` and open **Analytics** in the sidebar.

Notes:

- The token is read only by `src/lib/analytics/engine-query.ts` in server/edge
  code. It is never returned to the browser; the client only calls the
  session-authenticated `/api/admin/analytics` route.
- SQL is built from fixed templates + a validated dataset name + one of
  `24h` / `7d` / `30d`. No request input is interpolated.
- Snapshots are cached for 60 seconds per isolate; **Refresh** bypasses the
  cache. Range switches and refreshes require an admin session.
- With no token configured, the page shows setup instructions instead of an
  error.
- `502` = token rejected or provider error; `504` = the 4-second SQL timeout.
  Check `npx wrangler pages deployment tail --project-name voltedge` for
  `[admin-analytics]` logs.
- For local development, set the two required variables in `.env.local`.

### Querying without a separate API token

If Wrangler is logged in (`npx wrangler whoami`), its local OAuth token can call
the same SQL API, so no `Account Analytics Read` token is needed for ad-hoc
checks. The credential path is printed by `wrangler whoami`; on macOS it is
`~/Library/Preferences/.wrangler/config/default.toml`.

```bash
ACCOUNT_ID=b098edcb4a8a44e1025064e27c100675   # from `npx wrangler whoami`
TOKEN=$(grep -m1 '^oauth_token' "$HOME/Library/Preferences/.wrangler/config/default.toml" \
  | sed -E 's/^oauth_token[[:space:]]*=[[:space:]]*"?([^"]*)"?.*/\1/')

curl -sS "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/analytics_engine/sql" \
  -H "Authorization: Bearer $TOKEN" \
  --data-binary "SELECT blob1 AS eventName, sum(_sample_interval) AS events,
                 count(DISTINCT blob2) AS uniqueIds, max(timestamp) AS lastSeen
                 FROM voltedge_prod
                 WHERE timestamp >= NOW() - INTERVAL '1' DAY
                 GROUP BY eventName ORDER BY events DESC"
```

This token expires with the Wrangler session; re-run `npx wrangler login` if the
API returns `401`/`403`. For automation, create a dedicated
`Account Analytics Read` API token instead of reading the Wrangler file.

Schema: 20 blobs + 14 doubles + 1 index. `double1` is `schemaVersion` (must be
`2`); `blob2` is the random `eventId`; `blob1` is the event name; `blob3` is the
closed traffic-source category and `blob6` is the coarse ISO-2 country. Rows
written before v2 stored `eventTime` in `blob3` and `pageCurrency` in `blob6`; the
dashboard reads those slots only when `double1 = 2` and otherwise reports
`unknown`.

---

## 7. Rollback

1. Remove `ANALYTICS_UPSTREAM_URL` and `ANALYTICS_UPSTREAM_TOKEN` from the
   production Pages project, then redeploy. Events are dropped silently
   (`droppedNoProvider`); the site is unaffected.
2. Worker: `npx wrangler rollback --env production` (or redeploy a known-good
   version).
3. Do not delete datasets silently. Retention is three months (Cloudflare).

---

## 8. Known limitations

- Rate limiting and `eventId` dedup use in-memory maps per isolate
  (`src/app/api/analytics/route.ts`). They are not atomic across isolates or
  regions. Upgrade path: Durable Object or KV with atomic semantics.
- Analytics Engine retention is three months. Longer retention would require an
  export pipeline.
- Low-volume writes are not sampled in practice; `_sample_interval` is still the
  correct column to sum when estimating volumes.
- No synthetic production events. Production proof is a real consented visit.

---

## 9. Security checklist

- Tokens are account-scoped, never "all accounts". Rotate after incidents.
- Never commit secrets, `.dev.vars`, or `.wrangler/` state.
- Do not paste tokens into screenshots, chat, or issues.
- A 503 `provider_unavailable` on Pages almost always means the Pages token and
  the Worker secret differ.
- The ingest Worker returns no payload echo and logs no user data or token.
