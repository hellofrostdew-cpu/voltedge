-- ============================================================================
-- VoltEdge — patch 001
--
-- Run this once if you already executed supabase/schema.sql before this patch.
-- Fresh installs get the same function from schema.sql; running this again is
-- harmless (CREATE OR REPLACE).
--
-- Why: the original trigger always overwrote updated_at with now(), which
-- replaced a guide's editorial "Updated <date>" with the save timestamp.
-- The new version only auto-fills updated_at when the caller did not change it.
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  if new.updated_at is not distinct from old.updated_at then
    new.updated_at = now();
  end if;
  return new;
end;
$$;

-- Sanity check: the triggers still point at the function.
select tgname, tgrelid::regclass as table_name
from pg_trigger
where tgfoid = 'public.set_updated_at()'::regprocedure
order by table_name, tgname;
