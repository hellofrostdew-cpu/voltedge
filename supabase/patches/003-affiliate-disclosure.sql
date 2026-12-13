-- ============================================================================
-- VoltEdge — patch 003
--
-- Run this once if you already executed supabase/schema.sql before this patch.
-- Fresh installs get the same column from schema.sql.
--
-- Adds the editable affiliate disclaimer shown below product lists and offer
-- comparison tables. An empty string is a valid value and hides the notice on
-- the storefront; the default is only applied to existing rows once.
-- ============================================================================

alter table public.site_config
  add column if not exists affiliate_disclosure_text text not null
  default 'Prices and availability are subject to change without notice. We may earn a commission from purchases made through links on this site, at no additional cost to you. Please verify all details directly with the retailer before purchasing.';

-- Rows created before the column existed (or inserted with an explicit null by
-- a legacy client) receive the default. Admin-cleared empty strings are left
-- untouched so the notice stays hidden.
update public.site_config
set affiliate_disclosure_text = 'Prices and availability are subject to change without notice. We may earn a commission from purchases made through links on this site, at no additional cost to you. Please verify all details directly with the retailer before purchasing.'
where affiliate_disclosure_text is null;

-- Sanity check.
select id, length(affiliate_disclosure_text) as disclosure_length
from public.site_config;
