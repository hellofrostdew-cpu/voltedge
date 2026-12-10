-- VoltEdge: smart fetching + source uniqueness + editorial review states.
-- Safe to re-run. Run in Supabase → SQL Editor before deploying the matching app.

alter table public.products
  add column if not exists source_url text,
  add column if not exists review_status text not null default 'published',
  add column if not exists last_fetched_at timestamptz,
  add column if not exists fetch_warnings jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'products_review_status_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_review_status_check
      check (review_status in ('draft','needs_review','published'));
  end if;
end $$;

-- Products.slug is already unique. Guard it idempotently for older installs.
do $$
begin
  if not exists (
    select 1
    from pg_indexes
    where schemaname = 'public'
      and tablename = 'products'
      and indexdef like 'CREATE UNIQUE INDEX%(slug)%'
  ) then
    create unique index products_slug_idx on public.products (slug);
  end if;
end $$;

-- Canonical merchant URLs are unique when present. `canonicalSourceUrl()` in the
-- app removes tracking params, unwraps Awin, normalises hosts and canonicalises
-- AliExpress item ids. Existing rows remain allowed with source_url = null.
create unique index if not exists products_source_url_key
  on public.products (source_url)
  where source_url is not null;

create index if not exists products_review_status_idx
  on public.products (review_status);

-- Guides.slug is already the primary key. Fail loudly only if a legacy install
-- somehow lacks any unique index for slug; never silently delete duplicates.
do $$
begin
  if not exists (
    select 1
    from pg_indexes
    where schemaname = 'public'
      and tablename = 'guides'
      and indexdef like 'CREATE UNIQUE INDEX%(slug)%'
  ) then
    raise exception 'public.guides.slug needs a unique index; inspect duplicates first';
  end if;
end $$;

-- Public reads only expose reviewed published products.
drop policy if exists "public read visible products" on public.products;
create policy "public read visible products"
  on public.products for select
  to anon, authenticated
  using (visible = true and review_status = 'published');
