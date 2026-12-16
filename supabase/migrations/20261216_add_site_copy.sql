-- Additive migration: editable public copy stored alongside the single site_config row.
-- Safe for old code: existing queries ignore the extra column, and its default is an empty object.
alter table public.site_config
  add column if not exists site_copy jsonb not null default '{}'::jsonb;

comment on column public.site_config.site_copy is
  'Editable public copy validated by application schema. Empty object means use compiled defaults.';
