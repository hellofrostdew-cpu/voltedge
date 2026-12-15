-- ============================================================================
-- VoltEdge — patch 004
--
-- Run this once if you already executed supabase/schema.sql before this patch.
-- Fresh installs get the same column from schema.sql.
--
-- Adds the optional price-verification timestamp shown beneath storefront
-- prices. Existing rows stay NULL until an admin edits the price or manually
-- supplies a date; no historical dates are invented.
-- ============================================================================

alter table public.products
  add column if not exists price_checked_at timestamptz;

-- Sanity check.
select count(*) as products_without_price_check
from public.products
where price_checked_at is null;
