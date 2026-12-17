-- ============================================================================
-- VoltEdge — Supabase schema + seed
-- Generated from data/products.json, data/site-config.json, data/guide-views.json
-- and content/guides/*.md. Paste into Supabase → SQL Editor and run once.
--
-- Design notes:
--   * products/site_config keep their JSON document columns (images, specs,
--     offers, hero, categories) because the admin CMS edits whole documents.
--   * guides are normalised one row per guide.
--   * RLS is enabled everywhere. The storefront/admin server uses the
--     service_role key, which bypasses RLS, so no public write policies exist.
--   * Public read policies are included for visible products, site config,
--     guides and guide view counters (not required by the current server-side
--     code, but safe if a client ever reads with the anon key).
--   * Safe to re-run: tables use IF NOT EXISTS and seeds upsert by primary key.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Helpers
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  -- Callers that set updated_at explicitly (admin edits, product saves) keep
  -- their value; rows updated without touching it get the current timestamp.
  if new.updated_at is not distinct from old.updated_at then
    new.updated_at = now();
  end if;
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. products
-- ----------------------------------------------------------------------------
create table if not exists public.products (
  id                   text primary key,
  slug                 text not null unique,
  name                 text not null,
  brand                text not null default '',
  category             text not null
                       check (category in ('power-charging','desk-setup','audio-edc','travel-car')),
  short_description    text not null default '',
  description          text not null default '',
  images               jsonb not null default '[]'::jsonb,
  specs                jsonb not null default '[]'::jsonb,
  offers               jsonb not null default '[]'::jsonb,
  rating               numeric(2,1) not null default 0 check (rating >= 0 and rating <= 5),
  review_count         integer not null default 0 check (review_count >= 0),
  featured             boolean not null default false,
  bestseller           boolean not null default false,
  promo_code           text,
  custom_discount_badge text,
  video_url            text,
  visible              boolean not null default true,
  review_status        text not null default 'published'
                       check (review_status in ('draft','needs_review','published')),
  source_url           text,
  last_fetched_at      timestamptz,
  price_checked_at     timestamptz,
  fetch_warnings       jsonb not null default '[]'::jsonb,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- Keep `CREATE TABLE IF NOT EXISTS` installs re-runnable on legacy databases.
alter table public.products add column if not exists review_status text not null default 'published';
alter table public.products add column if not exists source_url text;
alter table public.products add column if not exists last_fetched_at timestamptz;
alter table public.products add column if not exists price_checked_at timestamptz;
alter table public.products add column if not exists fetch_warnings jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_review_status_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_review_status_check
      check (review_status in ('draft','needs_review','published'));
  end if;
end $$;

create index if not exists products_category_idx on public.products (category);
create index if not exists products_visible_idx  on public.products (visible);
create index if not exists products_featured_idx on public.products (featured) where featured;
create unique index if not exists products_slug_idx on public.products (slug);
create unique index if not exists products_source_url_key
  on public.products (source_url)
  where source_url is not null;
create index if not exists products_review_status_idx on public.products (review_status);

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. site_config (single row, id = "default")
-- ----------------------------------------------------------------------------
create table if not exists public.site_config (
  id           text primary key default 'default' check (id = 'default'),
  announcement jsonb not null default '{}'::jsonb,
  hero         jsonb not null default '{}'::jsonb,
  categories   jsonb not null default '[]'::jsonb,
  affiliate_disclosure_text text not null
               default 'Prices and availability are subject to change without notice. We may earn a commission from purchases made through links on this site, at no additional cost to you. Please verify all details directly with the retailer before purchasing.',
  site_copy    jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now()
);

-- Keep `CREATE TABLE IF NOT EXISTS` installs re-runnable on legacy databases.
alter table public.site_config
  add column if not exists affiliate_disclosure_text text not null
  default 'Prices and availability are subject to change without notice. We may earn a commission from purchases made through links on this site, at no additional cost to you. Please verify all details directly with the retailer before purchasing.';

alter table public.site_config
  add column if not exists site_copy jsonb not null default '{}'::jsonb;

drop trigger if exists site_config_set_updated_at on public.site_config;
create trigger site_config_set_updated_at
  before update on public.site_config
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. guides (replaces content/guides/*.md)
-- ----------------------------------------------------------------------------
create table if not exists public.guides (
  slug              text primary key,
  title             text not null,
  excerpt           text not null default '',
  content           text not null default '',
  published_at      timestamptz,
  updated_at        timestamptz not null default now(),
  author            text not null default '',
  author_role       text not null default '',
  category          text not null
                    check (category in ('power-charging','desk-setup','audio-edc','travel-car')),
  cover_image       text not null default '',
  reading_time      text not null default '',
  featured_products jsonb not null default '[]'::jsonb
);

drop trigger if exists guides_set_updated_at on public.guides;
create trigger guides_set_updated_at
  before update on public.guides
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. guide_views (replaces data/guide-views.json)
-- ----------------------------------------------------------------------------
create table if not exists public.guide_views (
  guide_slug text primary key,
  views      bigint not null default 0 check (views >= 0),
  updated_at timestamptz not null default now()
);

drop trigger if exists guide_views_set_updated_at on public.guide_views;
create trigger guide_views_set_updated_at
  before update on public.guide_views
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Row Level Security
-- ----------------------------------------------------------------------------
alter table public.products    enable row level security;
alter table public.site_config enable row level security;
alter table public.guides      enable row level security;
alter table public.guide_views enable row level security;

drop policy if exists "public read visible products" on public.products;
create policy "public read visible products"
  on public.products for select
  to anon, authenticated
  using (visible = true and review_status = 'published');

drop policy if exists "public read site config" on public.site_config;
create policy "public read site config"
  on public.site_config for select
  to anon, authenticated
  using (true);

drop policy if exists "public read guides" on public.guides;
create policy "public read guides"
  on public.guides for select
  to anon, authenticated
  using (true);

drop policy if exists "public read guide views" on public.guide_views;
create policy "public read guide views"
  on public.guide_views for select
  to anon, authenticated
  using (true);

-- No INSERT/UPDATE/DELETE policies: writes go through the service_role key only.
revoke insert, update, delete on public.products    from anon, authenticated;
revoke insert, update, delete on public.site_config from anon, authenticated;
revoke insert, update, delete on public.guides      from anon, authenticated;
revoke insert, update, delete on public.guide_views from anon, authenticated;

grant select on public.products    to anon, authenticated;
grant select on public.site_config to anon, authenticated;
grant select on public.guides      to anon, authenticated;
grant select on public.guide_views to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. Seed: products (8 rows)
-- ----------------------------------------------------------------------------
insert into public.products (
  id, slug, name, brand, category, short_description, description,
  images, specs, offers, rating, review_count, featured, bestseller,
  promo_code, custom_discount_badge, video_url, visible, created_at, updated_at
) values (
  'prod-b9d43018-2310-406a-9c4c-31295219c088',
  'colmi-r12-smart-ring-with-display-health-tracking-5atm-waterproof',
  'COLMI R12 Smart Ring with Display, Health Tracking, 5ATM Waterproof',
  '',
  'audio-edc',
  'COLMI R12 Smart Ring with Display, Health Tracking, 5ATM Waterproof',
  'Smart Ring with Built-in Display Screen The COLMI R12 Smart Ring features a built-in display screen for real-time tracking of health and activity data, offering a sleek and modern way to monitor your daily performance with ease.
Advanced Health Monitoring Capabilities Track key health metrics including Heart Rate Monitor, Blood Oxygen Monitor, Sleep Monitor, and Stress Monitor for comprehensive wellness insights throughout the day and night.
5 ATM Waterproof for All-Day Wear With a 5 ATM waterproof rating, the COLMI R12 is designed to withstand water exposure during swimming, showering, or intense workouts, making it ideal for active lifestyles.',
  '["https://ae-pic-a1.aliexpress-media.com/kf/A83516346db4c4d49a8a1cc15392ee8a4b.jpg","https://ae-pic-a1.aliexpress-media.com/kf/Sbe8d9647519848bf8e703b5662854f97P.jpg?has_lang=1&ver=2_220x220q75.jpg_.avif","https://ae-pic-a1.aliexpress-media.com/kf/S237d72b96e0c4b90b4fe724ba3892962P.jpg?has_lang=1&ver=2_220x220q75.jpg_.avif","https://ae-pic-a1.aliexpress-media.com/kf/Se96178a1f885472ca4cb609ffb6bea09l.jpg?has_lang=1&ver=2_220x220q75.jpg_.avif"]'::jsonb,
  '[]'::jsonb,
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":64.98,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256808306700569.html%253Fspm%253Da2g0o.productlist.main.23.2a476d9e0sSNPX%2526algo_pvid%253Df94141a9-a9ba-41d2-abf3-79f4e0ae8013%2526algo_exp_id%253Df94141a9-a9ba-41d2-abf3-79f4e0ae8013-22%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%252522428%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522fromPage%252522%25253A%252522search%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%25252179.98%25252164.98%252521%252521%25252179.98%25252164.98%252521%25254021030dcd17959941027751824e1031%25252112000045633133225%252521sea%252521US%2525210%252521ABX%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A44362002%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165384%2526curPageLogUid%253Dby7M2f3tiVGd%2526utparam-url%253Dscene%25253Asearch%25257Cquery_from%25253A%25257Cx_object_id%25253A1005008493015321%25257C_p_origin_prod%25253A","inStock":true}]'::jsonb,
  0,
  0,
  false,
  false,
  null,
  null,
  'https://video.aliexpress-media.com/play/u/ae_sg_item/1095216890732/p/1/e/6/t/10301/5000222306420.mp4?from=chrome&definition=h265',
  true,
  '2026-11-29T23:20:19.687Z'::timestamptz,
  '2026-11-29T23:20:19.687Z'::timestamptz
)
on conflict (id) do update set
  slug = excluded.slug,
  name = excluded.name,
  brand = excluded.brand,
  category = excluded.category,
  short_description = excluded.short_description,
  description = excluded.description,
  images = excluded.images,
  specs = excluded.specs,
  offers = excluded.offers,
  rating = excluded.rating,
  review_count = excluded.review_count,
  featured = excluded.featured,
  bestseller = excluded.bestseller,
  promo_code = excluded.promo_code,
  custom_discount_badge = excluded.custom_discount_badge,
  video_url = excluded.video_url,
  visible = excluded.visible,
  updated_at = excluded.updated_at;

insert into public.products (
  id, slug, name, brand, category, short_description, description,
  images, specs, offers, rating, review_count, featured, bestseller,
  promo_code, custom_discount_badge, video_url, visible, created_at, updated_at
) values (
  'prod-aa67df21-3465-4b83-a1a2-52d08b2436e7',
  'pd-240w-usb-c-data-transfer-fast-charging-cable-180-360-rotation-phone-charge-cord-for-iphone-16-17-type-c-devices-black',
  'PD 240W USB C Data Transfer Fast Charging Cable,180° & 360° Rotation Phone Charge Cord for iPhone 16/17,Type C Devices (Black)',
  '',
  'power-charging',
  'PD 240W USB C Data Transfer Fast Charging Cable, 180° & 360° Rotation Phone Charge',
  'Ultra-fast 240W PD charging support This 240W USB C data transfer cable delivers rapid charging with a maximum current of 5A, ensuring your devices charge efficiently and reliably. Ideal for high-performance smartphones and Type C devices.
180° and 360° rotating connector design Featuring a flexible 180° & 360° rotation mechanism, this elbow cable reduces strain on ports and allows for convenient positioning during charging or data transfer, especially during gaming or multitasking.',
  '["https://ae-pic-a1.aliexpress-media.com/kf/S1dd093cdef74414fa4ef14196efe4a3ft.jpg","https://ae-pic-a1.aliexpress-media.com/kf/Sa784a9f4d0af4bfe927a2d8bf21f45a0B.jpg_220x220q75.jpg_.avif","https://ae-pic-a1.aliexpress-media.com/kf/Scd7fc32af7ee4aecbb8de9c4e69a07d8S.jpg_220x220q75.jpg_.avif","https://ae-pic-a1.aliexpress-media.com/kf/S320fbd866b79458ba4c34ab36b58e588N.jpg_220x220q75.jpg_.avif"]'::jsonb,
  '[]'::jsonb,
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":18.23,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256812402633714.html%253Fspm%253Da2g0o.detail.pcDetailTopMoreOtherSeller.3.27617d95myh549%2526gps-id%253DpcDetailTopMoreOtherSeller%2526scm%253D1007.40050.354490.0%2526scm_id%253D1007.40050.354490.0%2526scm-url%253D1007.40050.354490.0%2526pvid%253D7f670b15-bd19-423d-ab80-c9c8551ac6ac%2526_t%253Dgps-id%25253ApcDetailTopMoreOtherSeller%25252Cscm-url%25253A1007.40050.354490.0%25252Cpvid%25253A7f670b15-bd19-423d-ab80-c9c8551ac6ac%25252Ctpp_buckets%25253A668%2525232846%2525238115%2525232000%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%25252230%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522sceneId%252522%25253A%25252230050%252522%25252C%252522fromPage%252522%25253A%252522recommend%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%25252119.32%2525211.09%252521%252521%252521128.01%2525217.19%252521%25254021613a6017959932620694744e0eb9%25252112000058789360469%252521rec%252521US%252521%252521ABXZ%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A44362002%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165391%2526utparam-url%253Dscene%25253ApcDetailTopMoreOtherSeller%25257Cquery_from%25253A%25257Cx_object_id%25253A1005012588948466%25257C_p_origin_prod%25253A","inStock":true}]'::jsonb,
  0,
  0,
  false,
  false,
  null,
  null,
  'https://video.aliexpress-media.com/play/u/ae_sg_item/3000933097625/p/1/e/6/t/10301/5000548378064.mp4?from=chrome&definition=h265',
  true,
  '2026-11-29T23:05:56.923Z'::timestamptz,
  '2026-11-29T23:05:56.923Z'::timestamptz
)
on conflict (id) do update set
  slug = excluded.slug,
  name = excluded.name,
  brand = excluded.brand,
  category = excluded.category,
  short_description = excluded.short_description,
  description = excluded.description,
  images = excluded.images,
  specs = excluded.specs,
  offers = excluded.offers,
  rating = excluded.rating,
  review_count = excluded.review_count,
  featured = excluded.featured,
  bestseller = excluded.bestseller,
  promo_code = excluded.promo_code,
  custom_discount_badge = excluded.custom_discount_badge,
  video_url = excluded.video_url,
  visible = excluded.visible,
  updated_at = excluded.updated_at;

insert into public.products (
  id, slug, name, brand, category, short_description, description,
  images, specs, offers, rating, review_count, featured, bestseller,
  promo_code, custom_discount_badge, video_url, visible, created_at, updated_at
) values (
  'prod-33ff3744-c8ee-4d67-9951-d0760d31a209',
  'new-4k-high-definition-handheld-sports-camera-180-rotation-for-recording-video-portable-camera-for-outdoor-travel',
  'New 4K High-definition Handheld Sports Camera 180 ° Rotation for Recording Video Portable Camera for Outdoor Travel Tripod Stand',
  '',
  'travel-car',
  'New 4K High-definition Handheld Sports Camera 180 ° Rotation for Recording Video Portable Camera for Outdoor Travel Tripod Stand',
  '',
  '["https://ae-pic-a1.aliexpress-media.com/kf/S202a70eb535d41bc9f241a41ea20f561F.jpg","https://ae-pic-a1.aliexpress-media.com/kf/Scd9f23e5238649fe895b81e8340eddc0C.jpg_220x220q75.jpg_.avif"]'::jsonb,
  '[]'::jsonb,
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":13.61,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256813421596721.html%253Fspm%253Da2g0o.detail.pcDetailTopMoreOtherSeller.12.6bca687c6A8MGG%2526gps-id%253DpcDetailTopMoreOtherSeller%2526scm%253D1007.40050.354490.0%2526scm_id%253D1007.40050.354490.0%2526scm-url%253D1007.40050.354490.0%2526pvid%253Dcfd42b46-c18c-4a4d-8289-bfffdf1001f4%2526_t%253Dgps-id%25253ApcDetailTopMoreOtherSeller%25252Cscm-url%25253A1007.40050.354490.0%25252Cpvid%25253Acfd42b46-c18c-4a4d-8289-bfffdf1001f4%25252Ctpp_buckets%25253A668%2525232846%2525238116%2525232002%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%25252217%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522sceneId%252522%25253A%25252230050%252522%25252C%252522fromPage%252522%25253A%252522recommend%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%25252143.40%25252113.61%252521%252521%252521287.64%25252190.21%252521%2525402103962917959924980044014e100a%25252112000061673150229%252521rec%252521US%252521%252521ABXZ%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A44362002%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165384%2526utparam-url%253Dscene%25253ApcDetailTopMoreOtherSeller%25257Cquery_from%25253A%25257Cx_object_id%25253A1005013607911473%25257C_p_origin_prod%25253A","inStock":true}]'::jsonb,
  0,
  0,
  false,
  false,
  null,
  null,
  'https://video.aliexpress-media.com/play/u/ae_sg_item/3000936361303/p/1/e/6/t/10301/5000665968049.mp4?from=chrome&definition=h265',
  true,
  '2026-11-29T22:56:21.203Z'::timestamptz,
  '2026-11-29T22:57:50.286Z'::timestamptz
)
on conflict (id) do update set
  slug = excluded.slug,
  name = excluded.name,
  brand = excluded.brand,
  category = excluded.category,
  short_description = excluded.short_description,
  description = excluded.description,
  images = excluded.images,
  specs = excluded.specs,
  offers = excluded.offers,
  rating = excluded.rating,
  review_count = excluded.review_count,
  featured = excluded.featured,
  bestseller = excluded.bestseller,
  promo_code = excluded.promo_code,
  custom_discount_badge = excluded.custom_discount_badge,
  video_url = excluded.video_url,
  visible = excluded.visible,
  updated_at = excluded.updated_at;

insert into public.products (
  id, slug, name, brand, category, short_description, description,
  images, specs, offers, rating, review_count, featured, bestseller,
  promo_code, custom_discount_badge, video_url, visible, created_at, updated_at
) values (
  'prod-743a04d0-c8e9-4bb6-9b31-1f1e6425bef7',
  'ai-camera-headphones-8mp-hd-recording-smart-ai-translation-ear-hanging-air-conduction-earphones-bluetooth-outdoor',
  'AI Camera Headphones 8MP HD Recording Smart AI Translation Ear Hanging Air Conduction Earphones Bluetooth Outdoor Cycling Record',
  '',
  'audio-edc',
  'AI Camera Headphones 8MP HD Recording Smart AI Translation Ear Hanging Air Conduction Earphones Bluetooth Outdoor Cycling Record',
  'Smart AI Translation Earphones with 8MP HD Recording Experience real-time language translation with AI camera headphones featuring 8MP HD recording. Perfect for travelers and multilingual users, this device captures audio and video with clarity and precision.
Wireless Bluetooth 5.3 Connectivity Enjoy seamless audio streaming with Bluetooth wireless technology. The air conduction earphone design ensures clear sound transmission without blocking your ears, ideal for outdoor and active use.',
  '["https://ae-pic-a1.aliexpress-media.com/kf/S74a37cec60334acd940d324d151b44e2J.png_220x220.png_.avif","https://ae-pic-a1.aliexpress-media.com/kf/S0f9a3678c5f740eeb3837bc8c4fad41aT.png_220x220.png_.avif","https://ae-pic-a1.aliexpress-media.com/kf/S629d7517ec1646fc948f78a78bc07fb54.jpg_220x220q75.jpg_.avif"]'::jsonb,
  '[{"label":"Connectivity","value":"Bluetooth","highlight":true}]'::jsonb,
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":30.72,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256812387397792.html%253Fspm%253Da2g0o.productlist.main.62.4f365ba57ZBoEl%2526algo_pvid%253D4535696b-7a74-441b-ae3a-3e2177328558%2526algo_exp_id%253D4535696b-7a74-441b-ae3a-3e2177328558-59%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%252522492%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522fromPage%252522%25253A%252522search%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%25252175.92%25252130.72%252521%252521%252521503.10%252521203.56%252521%2525402101528c17959888147692620e0f35%25252112000058755156633%252521sea%252521US%2525210%252521ABX%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A62eb6dd8%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165389%2526curPageLogUid%253D1ZAHElsgHF1x%2526utparam-url%253Dscene%25253Asearch%25257Cquery_from%25253A%25257Cx_object_id%25253A1005012573712544%25257C_p_origin_prod%25253A%2526_gl%253D1%252Aahoouw%252A_gcl_au%252AOTIxMzYzMDQ3LjE3OTU3MTYxMDc.%252A_ga%252ANzYzOTk0ODYuMTc5NDM0MzA5OQ..%252A_ga_VED1YSGNC7%252AczE3OTU5OTEzMTYkbzE4JGcwJHQxNzk1OTkxMzE2JGo2MCRsMCRoMA..","inStock":true}]'::jsonb,
  0,
  0,
  false,
  false,
  null,
  null,
  'https://video.aliexpress-media.com/play/u/ae_sg_item/2212945450823/p/1/e/6/t/10301/5000559816484.mp4?from=chrome&definition=h265',
  true,
  '2026-11-29T22:34:19.568Z'::timestamptz,
  '2026-11-29T22:46:22.022Z'::timestamptz
)
on conflict (id) do update set
  slug = excluded.slug,
  name = excluded.name,
  brand = excluded.brand,
  category = excluded.category,
  short_description = excluded.short_description,
  description = excluded.description,
  images = excluded.images,
  specs = excluded.specs,
  offers = excluded.offers,
  rating = excluded.rating,
  review_count = excluded.review_count,
  featured = excluded.featured,
  bestseller = excluded.bestseller,
  promo_code = excluded.promo_code,
  custom_discount_badge = excluded.custom_discount_badge,
  video_url = excluded.video_url,
  visible = excluded.visible,
  updated_at = excluded.updated_at;

insert into public.products (
  id, slug, name, brand, category, short_description, description,
  images, specs, offers, rating, review_count, featured, bestseller,
  promo_code, custom_discount_badge, video_url, visible, created_at, updated_at
) values (
  'prod-5d27a639-2526-45fd-b4b4-495008de9efe',
  'portable-gym-magnetic-phone-holder-with-magnet-base-attach-to-metal-surface-360-adjustable-gym-phone-holder-magnetic',
  'Portable Gym Magnetic Phone Holder with Magnet Base Attach to Metal Surface, 360° Adjustable Gym Phone Holder Magnetic Mount Fo',
  '',
  'power-charging',
  'Portable Gym Magnetic Phone Holder with Magnet Base Attach to Metal Surface, 360° Adjustable Gym Phone Holder Magnetic Mount Fo',
  '',
  '["https://ae-pic-a1.aliexpress-media.com/kf/S4860fa18e30247a3af375a0209b9033e6.jpg"]'::jsonb,
  '[]'::jsonb,
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":8.88,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256813037347039.html%253Fspm%253Da2g0o.detail.pcDetailTopMoreOtherSeller.1.606c452d186iOz%2526gps-id%253DpcDetailTopMoreOtherSeller%2526scm%253D1007.40050.354490.0%2526scm_id%253D1007.40050.354490.0%2526scm-url%253D1007.40050.354490.0%2526pvid%253D8c9fc706-bcdd-46c3-9650-230993ce2f9e%2526_t%253Dgps-id%25253ApcDetailTopMoreOtherSeller%25252Cscm-url%25253A1007.40050.354490.0%25252Cpvid%25253A8c9fc706-bcdd-46c3-9650-230993ce2f9e%25252Ctpp_buckets%25253A668%2525232846%2525238112%2525231997%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%25252237%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522sceneId%252522%25253A%25252230050%252522%25252C%252522fromPage%252522%25253A%252522recommend%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%2525219.97%2525211.09%252521%252521%25252166.04%2525217.18%252521%2525400b88ab8a17959907798375658e10be%25252112000060564647245%252521rec%252521US%252521%252521ABXZ%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A44362002%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165391%2526utparam-url%253Dscene%25253ApcDetailTopMoreOtherSeller%25257Cquery_from%25253A%25257Cx_object_id%25253A1005013223661791%25257C_p_origin_prod%25253A","inStock":true}]'::jsonb,
  0,
  0,
  false,
  false,
  null,
  null,
  null,
  true,
  '2026-11-29T22:24:32.565Z'::timestamptz,
  '2026-11-29T22:26:59.681Z'::timestamptz
)
on conflict (id) do update set
  slug = excluded.slug,
  name = excluded.name,
  brand = excluded.brand,
  category = excluded.category,
  short_description = excluded.short_description,
  description = excluded.description,
  images = excluded.images,
  specs = excluded.specs,
  offers = excluded.offers,
  rating = excluded.rating,
  review_count = excluded.review_count,
  featured = excluded.featured,
  bestseller = excluded.bestseller,
  promo_code = excluded.promo_code,
  custom_discount_badge = excluded.custom_discount_badge,
  video_url = excluded.video_url,
  visible = excluded.visible,
  updated_at = excluded.updated_at;

insert into public.products (
  id, slug, name, brand, category, short_description, description,
  images, specs, offers, rating, review_count, featured, bestseller,
  promo_code, custom_discount_badge, video_url, visible, created_at, updated_at
) values (
  'prod-9fd52ea5-626a-4e6e-84f0-94913577dd77',
  'lenovo-real-time-translator-headphones-ai-language-translation-earbuds-144-languages-accents-3-in-1-ows-ear-buds-for',
  'Lenovo Real Time Translator Headphones AI Language Translation Earbuds 144 Languages & Accents 3 in 1 OWS Ear Buds for Business',
  '',
  'audio-edc',
  'Lenovo Real Time Translator Headphones AI Language Translation Earbuds 144 Languages & Accents 3 in 1 OWS Ear Buds for Business',
  'AI-Powered Real-Time Translation The Lenovo Real Time Translator Headphones deliver instant language translation across 144 languages and accents, making global communication seamless for business travelers and international users.
True Wireless & Touch Control Equipped with True wireless technology and touch control buttons, these earbuds offer effortless navigation and a clutter-free listening experience with no wires to manage.
Active Noise Cancellation & HiFi Sound Featuring Active Noise-Cancellation and HiFi Headphone quality, these earbuds deliver immersive audio with rich sound clarity and enhanced focus in noisy environments.',
  '["https://ae-pic-a1.aliexpress-media.com/kf/S526f2f3c2446467cb4a390e265c7cb21t.jpg"]'::jsonb,
  '[]'::jsonb,
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":12.52,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256812581194249.html%253Fspm%253Da2g0o.productlist.main.24.4f365ba57ZBoEl%2526aem_p4p_detail%253D2026112913465416749900379004000002848794%2526algo_pvid%253D4535696b-7a74-441b-ae3a-3e2177328558%2526algo_exp_id%253D4535696b-7a74-441b-ae3a-3e2177328558-23%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%25252216%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522fromPage%252522%25253A%252522search%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%25252122.16%25252112.52%252521%252521%252521146.84%25252182.96%252521%2525402101528c17959888147692620e0f35%25252112000059321534850%252521sea%252521US%2525210%252521ABX%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A62eb6dd8%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165391%2526curPageLogUid%253DUDuRE0Evq0f3%2526utparam-url%253Dscene%25253Asearch%25257Cquery_from%25253A%25257Cx_object_id%25253A1005012767509001%25257C_p_origin_prod%25253A%2526search_p4p_id%253D2026112913465416749900379004000002848794_6%2526_gl%253D1%252A181t9m3%252A_gcl_au%252AOTIxMzYzMDQ3LjE3OTU3MTYxMDc.%252A_ga%252ANzYzOTk0ODYuMTc5NDM0MzA5OQ..%252A_ga_VED1YSGNC7%252AczE3OTU5ODc5NDIkbzE3JGcxJHQxNzk1OTg4ODIxJGo1NCRsMCRoMA..","inStock":true}]'::jsonb,
  0,
  0,
  false,
  false,
  null,
  null,
  null,
  true,
  '2026-11-29T21:56:36.623Z'::timestamptz,
  '2026-11-29T22:14:37.827Z'::timestamptz
)
on conflict (id) do update set
  slug = excluded.slug,
  name = excluded.name,
  brand = excluded.brand,
  category = excluded.category,
  short_description = excluded.short_description,
  description = excluded.description,
  images = excluded.images,
  specs = excluded.specs,
  offers = excluded.offers,
  rating = excluded.rating,
  review_count = excluded.review_count,
  featured = excluded.featured,
  bestseller = excluded.bestseller,
  promo_code = excluded.promo_code,
  custom_discount_badge = excluded.custom_discount_badge,
  video_url = excluded.video_url,
  visible = excluded.visible,
  updated_at = excluded.updated_at;

insert into public.products (
  id, slug, name, brand, category, short_description, description,
  images, specs, offers, rating, review_count, featured, bestseller,
  promo_code, custom_discount_badge, video_url, visible, created_at, updated_at
) values (
  'prod-dceb7841-eec8-458b-80f7-41decb498347',
  'wireless-mouse-bluetooth-2-4g-dual-mode-type-c-silent-3-dpi-adjustable-ergonomic-rechargeable-mice-for-l',
  'Wireless Mouse Bluetooth 2.4G Dual Mode Type-C Silent 3 DPI Adjustable Ergonomic Rechargeable Mice for Laptop Tablet Office',
  '',
  'desk-setup',
  'Wireless Mouse Bluetooth 2.4G Dual Mode Type-C Silent 3 DPI Adjustable Ergonomic Rechargeable Mice for Laptop Tablet Office',
  '',
  '["https://ae-pic-a1.aliexpress-media.com/kf/Sfec0cce639a144189e107e74ad874352B.jpg"]'::jsonb,
  '[{"label":"Connectivity","value":"Bluetooth","highlight":true}]'::jsonb,
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":17.2,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256812972132063.html%253Fspm%253Da2g0o.productlist.main.24.3e6e3dcdlUfdGx%2526aem_p4p_detail%253D202611290810169124706886923650002112968%2526algo_pvid%253D012432b1-a626-4947-9f18-fe64bd942d19%2526algo_exp_id%253D012432b1-a626-4947-9f18-fe64bd942d19-31%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%252522168%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522orig_sl_item_id%252522%25253A%2525221005013158446815%252522%25252C%252522orig_item_id%252522%25253A%2525221005013230906513%252522%25252C%252522fromPage%252522%25253A%252522search%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%25252118.29%2525211.09%252521%252521%252521121.22%2525217.26%252521%2525402101d33417959686166085507e0fb5%25252112000060366991292%252521sea%252521US%2525210%252521ABX%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A44362002%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165389%2526curPageLogUid%253DAsWHrDqq2c3O%2526utparam-url%253Dscene%25253Asearch%25257Cquery_from%25253A%25257Cx_object_id%25253A1005013158446815%25257C_p_origin_prod%25253A1005013230906513%2526search_p4p_id%253D202611290810169124706886923650002112968_8","inStock":true}]'::jsonb,
  0,
  0,
  false,
  false,
  null,
  null,
  null,
  true,
  '2026-11-29T21:06:36.700Z'::timestamptz,
  '2026-11-29T21:06:36.700Z'::timestamptz
)
on conflict (id) do update set
  slug = excluded.slug,
  name = excluded.name,
  brand = excluded.brand,
  category = excluded.category,
  short_description = excluded.short_description,
  description = excluded.description,
  images = excluded.images,
  specs = excluded.specs,
  offers = excluded.offers,
  rating = excluded.rating,
  review_count = excluded.review_count,
  featured = excluded.featured,
  bestseller = excluded.bestseller,
  promo_code = excluded.promo_code,
  custom_discount_badge = excluded.custom_discount_badge,
  video_url = excluded.video_url,
  visible = excluded.visible,
  updated_at = excluded.updated_at;

insert into public.products (
  id, slug, name, brand, category, short_description, description,
  images, specs, offers, rating, review_count, featured, bestseller,
  promo_code, custom_discount_badge, video_url, visible, created_at, updated_at
) values (
  'prod-c0ae6bdf-752b-4c8f-a3b5-29fe1fe96626',
  'mini-bluetooth-earbuds-with-charging-case-tws-in-ear-headphones-for-music-calls-sports-travel-5-colors',
  'Mini Bluetooth Earbuds with Charging Case, TWS In-Ear Headphones for Music Calls Sports Travel, 5 Colors',
  '',
  'audio-edc',
  'Mini Bluetooth Earbuds with Charging Case, TWS In-Ear Headphones for Music Calls Sports Travel, 5 Colors',
  '',
  '["https://ae-pic-a1.aliexpress-media.com/kf/S35e0243b634546aa891229a3aaa14201N.png"]'::jsonb,
  '[{"label":"Type","value":"True Wireless","highlight":true},{"label":"Connectivity","value":"Bluetooth","highlight":true},{"label":"Fit","value":"In-Ear","highlight":true},{"label":"Colors","value":"5","highlight":false}]'::jsonb,
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":8.46,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256813429277968.html%253Fspm%253Da2g0o.productlist.main.25.3e6e3dcd66AX7E%2526algo_pvid%253D012432b1-a626-4947-9f18-fe64bd942d19%2526algo_exp_id%253D012432b1-a626-4947-9f18-fe64bd942d19-24%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%2525222%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522fromPage%252522%25253A%252522search%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%2525219.55%2525211.09%252521%252521%25252163.30%2525217.20%252521%2525402101d33417959686166085507e0fb5%25252112000061656816780%252521sea%252521US%2525210%252521ABX%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A44362002%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165384%2526curPageLogUid%253DzltGtI2EXasi%2526utparam-url%253Dscene%25253Asearch%25257Cquery_from%25253A%25257Cx_object_id%25253A1005013615592720%25257C_p_origin_prod%25253A","inStock":true}]'::jsonb,
  0,
  0,
  false,
  false,
  null,
  null,
  null,
  true,
  '2026-11-29T20:50:10.675Z'::timestamptz,
  '2026-11-29T20:53:15.957Z'::timestamptz
)
on conflict (id) do update set
  slug = excluded.slug,
  name = excluded.name,
  brand = excluded.brand,
  category = excluded.category,
  short_description = excluded.short_description,
  description = excluded.description,
  images = excluded.images,
  specs = excluded.specs,
  offers = excluded.offers,
  rating = excluded.rating,
  review_count = excluded.review_count,
  featured = excluded.featured,
  bestseller = excluded.bestseller,
  promo_code = excluded.promo_code,
  custom_discount_badge = excluded.custom_discount_badge,
  video_url = excluded.video_url,
  visible = excluded.visible,
  updated_at = excluded.updated_at;

-- ----------------------------------------------------------------------------
-- 8. Seed: site_config
-- ----------------------------------------------------------------------------
insert into public.site_config (id, announcement, hero, categories, affiliate_disclosure_text, site_copy, updated_at)
values (
  'default',
  '{"visible":true,"badgeLabel":"Curated","affiliateLabel":"Awin Affiliate","linkLabel":"Affiliate Disclosure","linkHref":"/legal/affiliate-disclosure"}'::jsonb,
  '{"badge":"Specs Checked Against the Listing \u2022 GaN & Qi2 Products","headlinePrefix":"Power Your Desk With","headlineHighlight":"Next-Gen Silicon.","subheadline":"We curate GaN chargers, Qi2 magnetic charging stations, monitor light bars, USB-C hubs, cables, and desk accessories. Every listing is checked for title, brand, specifications, variant, and buy link, with the AliExpress price and check date shown on each product.","primaryCta":{"label":"Browse the Catalog","href":"/catalog"},"secondaryCta":{"label":"Read Buying Guides","href":"/guides"},"stats":[{"value":"240W","label":"Highest PD 3.1 Rating in Catalog","tone":"sky"},{"value":"Awin","label":"Affiliate Network for All Buy Links","tone":"violet"},{"value":"auto","label":"Products Checked Against AliExpress","tone":"emerald"}],"mediaType":"video","mediaUrl":"/videos/hero-banner.mp4","posterUrl":"/images/hero/hero-banner.jpg"}'::jsonb,
  '[{"id":"power-charging","name":"GaN Power & MagSafe Charging","shortName":"Power & Charging","description":"GaN chargers, Qi2 magnetic charging stations, power banks, and charging cables.","iconName":"Zap","badgeText":"Up to 240W PD 3.1"},{"id":"desk-setup","name":"Ergonomic Desk & Workspace","shortName":"Desk Setup","description":"Monitor light bars, USB-C docking stations, compact displays, and desk accessories.","iconName":"Monitor","badgeText":"Desk Essentials"},{"id":"audio-edc","name":"Hi-Res Audio & Daily Carry","shortName":"Audio & EDC","description":"Wireless earbuds, translation headphones, smart rings, and everyday tech.","iconName":"Headphones","badgeText":"Everyday Audio"},{"id":"travel-car","name":"Travel Tech & MagSafe Car Mounts","shortName":"Travel & Car","description":"Travel adapters, car chargers, and magnetic car charging mounts.","iconName":"Compass","badgeText":"Travel & Car"}]'::jsonb,
  'Prices and availability are subject to change without notice. We may earn a commission from purchases made through links on this site, at no additional cost to you. Please verify all details directly with the retailer before purchasing.',
  '{"brand":{"tagline":"Tech Curation"},"header":{"allProductsLabel":"All Products","guidesLabel":"Buying Guides","searchPlaceholder":"Search 140W GaN, Qi2, TB4...","mobileSearchPlaceholder":"Search 140W GaN, MagSafe, DAC...","mobileCatalogLabel":"\u26a1 All Curated Tech","mobileGuidesLabel":"\ud83d\udcd8 Buying Guides"},"home":{"categories":{"heading":"Shop by Category","intro":"Every product is selected using manufacturer-stated specifications, the checked variant, its rating, and a manually checked AliExpress price.","ctaLabel":"View Full Catalog"},"deals":{"badge":"Curated Picks","heading":"Price-Checked Deals","intro":"GaN chargers, MagSafe stations, and Thunderbolt hubs, with AliExpress price and check date shown on every card.","ctaPrefix":"Compare All","ctaSuffix":"Devices","emptyState":"No featured products are published yet. Browse the full catalog to see all available products."},"trust":{"items":[{"heading":"Price Checked","body":"Every product shows the checked price and the date it was last checked."},{"heading":"Listing Specs Confirmed","body":"Listing titles, brands, specifications, and variants are checked manually against the merchant listing."},{"heading":"Variant and Buy Link Checked","body":"The listed variant and outbound buy link are checked against the merchant listing; confirm your options and final terms at checkout."},{"heading":"Affiliate Links Through Awin","body":"All outbound buy links go through the Awin Affiliate Network. We may earn a commission at no additional cost to you."}]},"guides":{"badge":"Buying Guides","heading":"Comparison Guides","intro":"Compare specifications, compatibility requirements, and buying criteria before you choose a charger, dock, cable, or desk accessory.","ctaLabel":"View All Buying Guides"}},"productCard":{"bestsellerLabel":"Featured","priceCheckedLabel":"Price Checked","noOfferLabel":"No current offer listed","checkPriceLabel":"Check Price","checkAvailabilityLabel":"Check availability","specsLabel":"Specs","checkMerchantLabel":"Check at merchant"},"catalog":{"badge":"Curated Tech Catalog","heading":"Curated Tech Catalog","intro":"Search curated GaN chargers, Qi2 MagSafe docks, monitor light bars, hubs, cables, and desk gear by listed specification or category.","searchPlaceholder":"Filter by product name, brand, or spec (e.g. ''140W'', ''Qi2'', ''UGREEN'', ''LDAC'')...","sortLabel":"Sort By:","sortFeatured":"Featured","sortRating":"Highest Rated","sortPriceAsc":"Price: Low to High","sortPriceDesc":"Price: High to Low","allProductsLabel":"All Products","quickSpecLabel":"Quick Spec Filter:","resultsPrefix":"Showing","resultsSuffix":"curated tech products","clearFiltersLabel":"Clear active filters","emptyHeading":"No Matching Products Found","emptyParagraph":"We couldn''t find any curated products matching your search or specification filter. Try searching for \"140W\", \"Qi2\", or \"Thunderbolt\".","resetFiltersLabel":"Reset All Filters"},"productPage":{"priceLabel":"Checked AliExpress price","soldViaPrefix":"Sold via","buyAtPrefix":"Buy at","noOfferLabel":"No current offer listed","noOfferHelp":"Check current availability and terms with the merchant.","compareOffersHeading":"AliExpress offer","availableStatus":"Listed as available when checked","unavailableStatus":"No current listing shown","termsNote":"Merchant terms apply at checkout","checkAvailabilityLabel":"Check availability","offerAvailableCta":"View listing","offerUnavailableCta":"Check at merchant","brandSpecLabel":"Listed Spec","featuredBadge":"Featured","specsHeading":"Hardware Specifications","affiliateNote":"Affiliate link: VoltEdge may earn a commission from Awin/AliExpress at no extra cost to you.","videoBadge":"Product Video","videoHeading":"Product Overview","videoCaption":"Product overview of the {brand} hardware, ports, and listed specifications.","relatedGuidesBadge":"Buying Guidance","relatedGuidesHeading":"Guides for This Product","relatedGuidesIntro":"Relevant buying checks and comparisons that reference this product.","readGuideLabel":"Read guide \u2192","relatedProductsPrefix":"More in"},"guideCard":{"readGuideLabel":"Read Guide","authorPrefix":"By","fallbackCategoryLabel":"Buying Guide"},"guidesHub":{"badge":"Buying Guides","heading":"Buying Guides","intro":"Compare specifications, compatibility requirements, and buying criteria across chargers, docks, cables, monitors, and desk gear."},"guidePage":{"badge":"Buying Guide","sidebarHeading":"Editorial Independence","sidebarBody":"Products are selected using manufacturer-stated specifications, the checked variant, product ratings, and manually checked prices. Outbound buy links go through the Awin Affiliate Network.","featuredBadge":"\u26a1 Featured in This Guide","picksHeading":"Featured Products","guidesBreadcrumbLabel":"Buying Guides","tocHeading":"In This Buying Guide"},"footer":{"disclosureText":"FTC Affiliate Disclosure: VoltEdge is an independent tech curation publication. Outbound buy links currently go through the Awin Affiliate Network to AliExpress listings. When you click an outbound link and make a purchase, we may earn a commission at no additional cost to you.","blurb":"Curation for GaN chargers, Qi2 MagSafe stations, monitor lighting, and USB-C hubs and desk accessories, with checked prices and check dates shown on each product.","categoriesHeading":"Curated Categories","guidesHeading":"Buying Guides","legalHeading":"Legal & Transparency","guidesFallbackLabel":"Browse all guides","affiliateLabel":"Affiliate Disclosure (FTC)","privacyLabel":"Privacy & Cookie Policy","termsLabel":"Terms of Service","analyticsSettingsLabel":"Analytics settings","copyrightName":"VoltEdge","rightsLabel":"All rights reserved.","priceNote":"Prices are checked against merchant listings; the check date is shown on each product, and availability can change."},"notFound":{"heading":"404 \u2014 Page Not Found","paragraph":"The page you requested could not be found. It may have moved, or the link may be incorrect.","homeButtonLabel":"Back to Home","catalogButtonLabel":"Browse the Catalog"}}'::jsonb,
  '2026-12-16T00:00:00.000Z'::timestamptz
)
on conflict (id) do update set
  announcement = excluded.announcement,
  hero = excluded.hero,
  categories = excluded.categories,
  affiliate_disclosure_text = excluded.affiliate_disclosure_text,
  site_copy = excluded.site_copy,
  updated_at = excluded.updated_at;

-- ----------------------------------------------------------------------------
-- 9. Seed: guides (6 rows, mirrored from content/guides/*.md)
-- ----------------------------------------------------------------------------
insert into public.guides (
  slug, title, excerpt, content, published_at, updated_at, author, author_role,
  category, cover_image, reading_time, featured_products
) values (
  'best-100w-macbook-charger',
  'Best 100W MacBook Charger in 2026: Buying Checklist',
  'How to choose a MacBook charger with documented 100W charging support, including PD negotiation, port sharing, GaN, region, cables, and alternatives.',
  '
## Short answer

A **“100W MacBook charger”** must match the MacBook’s documented USB-C Power Delivery requirement, not just have “100W” in the title. Check:

1. your MacBook model and charging requirement;
2. charger output per port;
3. shared output when other devices are connected;
4. supported PD profiles;
5. cable capability;
6. regional plug and exact regional model;
7. listed certification.

A **160W charger** can negotiate a lower output when the laptop, cable, shared load, or charger does not support 160W. But a 160W ceiling does **not** prove 100W MacBook charging; verify that the exact model documents 100W USB-C PD or higher and can accept it. Conversely, a charger’s 100W ceiling cannot make a laptop accept faster charging.

## What “100W” can mean

**100W** can describe:

- charger total output;
- charger per-port output;
- laptop maximum input;
- cable current/voltage rating;
- a negotiated PD session;
- marketing shorthand for a charger family, not this regional model.

These are not interchangeable. The actual rate depends on the weakest compatible part of the charging chain.

```text
MacBook supported input
+ charger available output
+ cable capability
+ connected shared load
+ regional model
→ negotiated charging rate
```

Do not infer 100W operation from wattage in a title. Check the **MacBook**, **charger**, and **cable** instructions.

## MacBook matching

Before buying, find Apple’s specification for your MacBook:

- supported USB-C charging power;
- charger output recommendation;
- USB-C PD support;
- which ports can charge;
- whether charging slows while other USB-C devices are connected;
- included charger output, if relevant;
- display or peripheral power needs;
- any model-specific PD profile requirements.

### MacBook Air, 13-inch MacBook Pro, 14-inch, 16-inch, or other models?

Match charger wattage to **your model**, not a generic “MacBook Pro.” A larger display, faster CPU, external displays, or other USB-C accessories can change what you need. Apple’s recommendation for a 14-inch or 16-inch MacBook Pro is not a substitute for checking a MacBook Air specification. Never assume “100W MacBook charger” means every MacBook can accept 100W.

### Already have a charger?

Test charging while the MacBook is awake and in normal use. Check `System Settings → Battery` on macOS or equivalent charging status, and verify with the manufacturer rather than relying on a phone photograph. Do not infer battery health or charging rate from charging time alone.

## Charger selection

### USB-C Power Delivery vs Quick Charge

Use **USB-C Power Delivery** supported by your MacBook. Qualcomm Quick Charge, proprietary fast charging, or USB-A output does not substitute unless Apple explicitly documents compatibility. A multi-protocol charger can support PD plus other protocols; verify PD output per port.

### PD version

Check which PD version and profiles the manufacturer documents. A charger can say PD 3.1 while the connected device uses PD 3.0; negotiation uses a supported common profile. Do not assume PD 3.1 equals 240W or that USB-C means PD. See [Thunderbolt 4 vs USB4](/guides/thunderbolt-4-vs-usb4), which is about **data transport**, not charging speed.

### GaN III or silicon?

**GaN / GaN III** is a charger construction technology, not a separate charging protocol. GaN chargers can be smaller or run cooler depending on their design, but sustained output still depends on thermal limits and implementation. Compare manufacturer-stated output, shared power, ports, thermal guidance, listed certifications, and warranty. A small GaN charger can still be insufficient if it cannot deliver enough power. See [Best GaN III Fast Chargers](/guides/best-gan-chargers-2026).

### Port count

Ask whether “100W” is per port or total. With multiple ports, connected devices share a power budget unless explicitly documented otherwise. A 4-port 100W charger is not four independent 100W ports. Check:

- per-port maxima;
- total output;
- output when USB-C + USB-A are connected;
- output when two USB-C devices are connected;
- which port receives highest power;
- shared-power behavior for your MacBook.

### Plug, region, cable

- Confirm US, EU, UK, Australia, or interchangeable-plug regional model.
- Confirm mains voltage/frequency only if relevant to regional model.
- Confirm included cable or buy a cable with sufficient **USB-C PD current/voltage rating**, not just data speed.
- A USB4 / Thunderbolt cable does not automatically prove charging power; check both data and PD ratings.
- Confirm cable length and physical connector direction.

**Catalog checks:** The listed **UGREEN 160W** charger can be checked as a higher-wattage candidate, but verify that the **regional model** supports your MacBook’s required PD profile, output per port, shared power, plug type, certifications, and included cable. The listed name mentions EU foldable; verify the plug version you will receive. The listed **PD 240W cable** can be checked for PD rating, but it requires a compatible charger; a cable does not create 240W.

## Recommendation framework

### If your MacBook lists 100W USB-C PD

- Find a charger whose **single relevant port** can deliver at least 100W.
- Prefer documented PD support over wattage marketing.
- Choose a sufficiently rated cable.
- Choose per-port output or a shared-power configuration that leaves 100W available to the MacBook.
- Match region and case/workspace requirements.
- Choose a 140W or 160W charger only if the manufacturer documents that output for the relevant port.

### If your MacBook lists less than 100W

Match your documented requirement. Buying a 100W charger isn’t harmful if other requirements match, but it won’t make your MacBook accept faster input. Check your actual model.

### If you don’t know your MacBook requirement

Find Apple’s official specification first. Do not buy based on a “100W MacBook charger” title. The original MacBook charger may be replacement or backup if it meets your needs; match original output and regional model.

### If you need ports

Verify charging **and** data/display peripherals. A charger-only 100W unit won’t replace a USB-C hub. Conversely, a hub’s advertised 160W doesn’t prove charger-style output; verify PD passthrough and shared power. Consider [Thunderbolt 4 vs USB4](/guides/thunderbolt-4-vs-usb4) before choosing a dock.

## Which should you choose?

- **Original 100W MacBook charger:** simplest documented replacement or backup if output and region match.
- **Standalone 100W USB-C PD charger with documented output:** replacement when output and PD profiles match.
- **140W / 160W charger with documented output:** when single-port output, region, case, size, and shared-power needs match.
- **Smaller charger:** when your MacBook’s documented requirement permits it.
- **Multi-port charger:** when other devices are used, but inspect shared-power limits.
- **USB-C hub + separate charger:** when data/display peripherals are also needed.

## Who this is for

- MacBook Air and MacBook Pro owners replacing a charger;
- buyers whose MacBook lists 100W USB-C PD charging;
- remote workers needing ports in addition to power;
- travelers checking regional plugs, size, foldability, and cables;
- anyone comparing GaN chargers without relying on wattage marketing.

## Alternatives

- Keep or buy your MacBook’s original output and regional charger.
- Use a 65W or lower-wattage charger with documented output if your MacBook’s documented minimum permits; it may charge more slowly or not at full speed.
- Use a 140W / 160W charger with documented output if the relevant port supports it.
- Use a separate USB-C hub for data/display plus your known charger.
- Use a Thunderbolt / USB4 dock only after checking PD passthrough, shared power, displays, data, and certification.

## Purchase checklist

1. Confirm exact MacBook model.
2. Find Apple’s supported charging power.
3. Confirm your MacBook accepts 100W or identify your actual requirement.
4. Confirm USB-C Power Delivery support.
5. Confirm charger output per relevant port.
6. Confirm total output and shared-power behavior.
7. Confirm other connected devices won’t reduce MacBook charging.
8. Confirm supported PD profiles.
9. Confirm regional plug and model.
10. Confirm cable PD current/voltage rating.
11. Confirm data/display peripherals are separate or included.
12. Confirm certification, warranty, and return policy.

## FAQ

### Does a 100W charger mean my MacBook will charge at 100W?

No. The MacBook must support it, the charger’s relevant port must provide it, the cable must support it, shared load must leave it available, and negotiation must select a compatible profile. Check your MacBook model.

### Does a 160W charger safely charge a 100W MacBook?

It can negotiate 100W if all other links support it; it doesn’t force 160W. Verify exact model and PD profiles. Safe charging still requires a compatible charger and cable with documented ratings.

### Is GaN required for 100W?

No. GaN is construction technology, not a protocol. It can help size, heat, or weight, but output and PD compatibility are what matter.

### Is QC4.0 the same as USB-C PD?

No. Qualcomm Quick Charge and USB-C Power Delivery are different protocols. Use USB-C PD unless Apple documents another compatibility path. Check both data and charging support separately.

### Is a Thunderbolt cable always a 100W charging cable?

No. Thunderbolt focuses on data transport. Check explicit PD current/voltage rating and connector type; some cables support both, but don’t infer one from the other.
',
  '2026-12-10'::timestamptz,
  '2026-12-17'::timestamptz,
  'VoltEdge Editorial',
  'Editorial Team',
  'power-charging',
  'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=1200&q=80',
  '7 min read',
  '["ugreen-160w-smart-display-gan-charger-with-retractable-cable-pd-3-1-qc4-0-eu-foldable-for-macbook-pro-laptop-iphone-18","pd-240w-usb-c-data-transfer-fast-charging-cable-180-360-rotation-phone-charge-cord-for-iphone-16-17-type-c-devices-black"]'::jsonb
)
on conflict (slug) do update set
  title = excluded.title,
  excerpt = excluded.excerpt,
  content = excluded.content,
  published_at = excluded.published_at,
  updated_at = excluded.updated_at,
  author = excluded.author,
  author_role = excluded.author_role,
  category = excluded.category,
  cover_image = excluded.cover_image,
  reading_time = excluded.reading_time,
  featured_products = excluded.featured_products;

insert into public.guides (
  slug, title, excerpt, content, published_at, updated_at, author, author_role,
  category, cover_image, reading_time, featured_products
) values (
  'best-gan-chargers-2026',
  'The Best GaN III Fast Chargers in 2026: Buying Checklist',
  'How to compare GaN III chargers on manufacturer-stated output, shared power, ports, thermal guidance, travel features, listed certifications, and real workload.',
  '
## Why Silicon Chargers Are Obsolete in 2026

Gallium Nitride (**GaN III**) chargers can be smaller and run cooler than older silicon designs, but size, heat, and sustained output still depend on the charger''s design and thermal limits.

## Understanding USB-C PD 3.1 (140W vs 100W)

Older USB Power Delivery 3.0 chargers maxed out at 20V/5A (100W). The Extended Power Range (**EPR**) introduced in **PD 3.1** scales voltage up to 28V/5A (**140W**) and even 48V/5A (**240W**).

| Feature | Legacy PD 3.0 | Next-Gen PD 3.1 (GaN III) |
| :--- | :--- | :--- |
| Max Single-Port Power | 100W (20V/5A) | 140W - 240W EPR, when supported |
| Laptop charging | Depends on laptop PD requirement | Depends on laptop, port, shared load, and charger |
| Thermal guidance | Check sustained output | Check sustained output; GaN does not remove every thermal limit |

## Catalog Pick: UGREEN 160W Smart Display GaN Charger

A listed **UGREEN 160W Smart Display GaN Charger** can be evaluated as a higher-wattage candidate, but verify the exact regional model''s supported inputs/outputs, per-port limits, shared power, plug type, certifications, and included cables. A 160W ceiling is not proof that every port receives 160W simultaneously or that a connected laptop will accept 160W.

Match charger wattage to the device''s documented requirement; buying substantially more power is useful only when port count, port types, size, and power sharing fit.

## How to Choose the Right Wattage for Your Setup

1. **Solo Ultrabook + Phone Users (65W–100W):** Ideal for MacBook Air, iPad Pro, and iPhone 16 Pro.
2. **Pro Creators & Dual-Device Desks (140W–160W):** Essential if you run a 16-inch MacBook Pro or Windows workstation alongside a tablet and smartphone.
3. **Mobile Engineers:** Pair a wall charger with documented output with a high-discharge PD 3.1 power bank only when its output, regional model, capacity, and safety requirements match the field work.

## A Practical Comparison Checklist

Use the product''s manufacturer-stated specifications rather than wattage marketing alone. Compare chargers on the same basis:

| Question | What to verify |
| --- | --- |
| Single-port output | Maximum wattage per port and which physical port receives it. |
| Shared total output | What happens to per-port output when multiple devices are connected. |
| Port mix | USB-C PD ports, USB-A outputs, foldable plugs, and cable bundling. |
| Thermal guidance | Sustained output under your actual workload, not only a short burst. |
| Travel readiness | Size, weight, interchangeable plugs, foldable prongs, and cable storage. |
| Listed certifications | Certifications listed for the exact regional model you will buy. |

The right charger is not always the highest-wattage model. A compact 65W or 100W charger can be the better daily carry when its port layout and sustained output fit your devices. See [Qi2 MagSafe + Thunderbolt 4 setup](/guides/ultimate-magsafe-desk-setup), [MacBook charging for 100W](/guides/best-100w-macbook-charger), and [Qi2 vs MagSafe](/guides/qi2-vs-magsafe) when charging is only one part of a wider purchase.

## FAQ

### Is USB-C PD 3.1 the same thing as USB4?

No. USB-C PD 3.1 can negotiate higher charging power on compatible devices; USB4 refers to data transport. A charger does not need USB4 data ports to provide USB-C Power Delivery.

### Should I use a faster charger on an older phone or laptop?

A compatible faster charger normally charges at the rate the receiving device permits. Check the manufacturer''s supported charging standards; adapters cannot add capabilities the receiving hardware lacks.

### What happens when a multi-port charger shares its power budget?

Connected devices divide the charger''s available power. Per-port maxima are not all delivered simultaneously unless the model explicitly documents that total output.
',
  '2026-01-15'::timestamptz,
  '2026-12-17'::timestamptz,
  'VoltEdge Editorial',
  'Editorial Team',
  'power-charging',
  'https://images.unsplash.com/photo-1595756630832-848909a39597?auto=format&fit=crop&w=1200&q=80',
  '3 min read',
  '["ugreen-160w-smart-display-gan-charger-with-retractable-cable-pd-3-1-qc4-0-eu-foldable-for-macbook-pro-laptop-iphone-18","pd-240w-usb-c-data-transfer-fast-charging-cable-180-360-rotation-phone-charge-cord-for-iphone-16-17-type-c-devices-black","baseus-qi2-magnetic-power-bank-10000mah-15w-wireless"]'::jsonb
)
on conflict (slug) do update set
  title = excluded.title,
  excerpt = excluded.excerpt,
  content = excluded.content,
  published_at = excluded.published_at,
  updated_at = excluded.updated_at,
  author = excluded.author,
  author_role = excluded.author_role,
  category = excluded.category,
  cover_image = excluded.cover_image,
  reading_time = excluded.reading_time,
  featured_products = excluded.featured_products;

insert into public.guides (
  slug, title, excerpt, content, published_at, updated_at, author, author_role,
  category, cover_image, reading_time, featured_products
) values (
  'monitor-light-bar-guide',
  'Why Every Developer & Designer Needs an Asymmetric Monitor Light Bar',
  'A practical look at high-CRI monitor light bars, asymmetrical lens designs, and bias lighting for a more comfortable desk setup.',
  '
## The Problem with Traditional Desk Lamps

Traditional desk lamps can occupy valuable desk space and either shine light toward your eyes or create reflections on the monitor coating. Staring at a bright monitor in a dark room can also make screen contrast uncomfortable.

## How Asymmetric Monitor Light Bars Are Designed

Many **asymmetric monitor light bars** use an internal reflector and cutoff lens intended to direct light toward the desk rather than the screen. Check the exact model''s documented beam design, brightness, and mounting requirements.

* **Glare control:** A well-designed asymmetric lens aims to keep light off the display panel; check the exact model and test placement in your room.
* **Desk brightness:** Brightness varies by model and distance; check the manufacturer''s stated output and test in your normal room.
* **Rear Bias Backlight:** Softens the contrast ratio between your monitor and the wall behind it.

## Why High CRI Matters for Creatives

Color Rendering Index (**CRI**) describes how accurately a light source reveals surface colors compared with a reference light source. Lower-CRI LED strips can make skin tones and print swatches look less accurate. Check the manufacturer''s stated CRI, brightness, and color temperature on the exact model before assuming color-critical accuracy.

## How to Evaluate a Screenbar in Person

Specifications alone cannot show whether a bar fits your monitor or produces comfortable light. Check the following in your actual room:

1. **Mounting:** Confirm VESA-hat, clamp, adhesive, or built-in-top mounting against your monitor and enclosure.
2. **Placement:** Align the light just outside the active screen edge; raise or tilt it until keyboard shadows disappear without reflections on the panel.
3. **Brightness and warmth:** Dim in a dark room and test your normal daytime level. Color accuracy checks should use the monitor''s calibrated settings, not a phone photograph.
4. **Glare test:** Use your normal keyboard, desk surface, glasses, and monitor coating. Check both direct eye-level glare and reflections in the screen.
5. **Power:** Check USB-C, USB-A, or battery operation, cable length, charging needs, and whether brightness persists.
6. **Controls:** Prefer accessible dimming and color-temperature controls if you work long sessions or share the desk.

A screenbar should improve keyboard and peripheral visibility while keeping screen contrast comfortable; brighter is not automatically better. For a complete workspace plan, read [Ultimate Qi2 MagSafe & Thunderbolt 4 Desk Setup](/guides/ultimate-magsafe-desk-setup). Before spending on extra peripherals, use the [workspace compatibility checklist](/guides/ultimate-magsafe-desk-setup#compatibility-checklist-before-buying).

## FAQ

### Is high CRI the same as high brightness?

No. CRI describes color fidelity, while brightness describes light output. A bright low-CRI lamp can still make colors look muddy; a high-CRI lamp still needs appropriate brightness for your room.

### Is a high-CRI screenbar worth it for ordinary coding?

High-CRI lighting can make peripheral detail and color cues easier to see, but color accuracy at the display itself depends on monitor calibration. Evaluate comfort and glare first.

### Should the light bar touch the monitor?

No. Confirm the mount is designed for your monitor, leave any required clearance, and choose a placement that does not reflect into the screen or obstruct ventilation.
',
  '2026-02-01'::timestamptz,
  '2026-12-17'::timestamptz,
  'VoltEdge Editorial',
  'Editorial Team',
  'desk-setup',
  'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=1200&q=80',
  '2 min read',
  '["kemigleam-monitor-light-bar-dt02-1p-screen-light-desk-lamp-computer-light-student-eye-protection"]'::jsonb
)
on conflict (slug) do update set
  title = excluded.title,
  excerpt = excluded.excerpt,
  content = excluded.content,
  published_at = excluded.published_at,
  updated_at = excluded.updated_at,
  author = excluded.author,
  author_role = excluded.author_role,
  category = excluded.category,
  cover_image = excluded.cover_image,
  reading_time = excluded.reading_time,
  featured_products = excluded.featured_products;

insert into public.guides (
  slug, title, excerpt, content, published_at, updated_at, author, author_role,
  category, cover_image, reading_time, featured_products
) values (
  'qi2-vs-magsafe',
  'Qi2 vs MagSafe: What Phone Buyers Need to Check in 2026',
  'A practical comparison of Qi2 Certified magnetic charging and Apple MagSafe, including compatibility, cases, power, accessories, alternatives, and a buying checklist.',
  '
## Short answer

**Qi2** is a **Wireless Power Consortium standard for magnetic inductive charging**. **MagSafe** is Apple’s magnetic charging and accessory ecosystem for supported iPhones. They are not mutually exclusive labels: **Qi2 Certified** chargers can be designed for compatibility with MagSafe on supported iPhones. A product named “magnetic” or “MagSafe-compatible” is not necessarily Qi2 Certified, and Qi2 certification alone does not prove every accessory attachment, power level, or case combination works.

The safe test is to read the phone and charger instructions, use the intended case, verify placement and orientation, and measure or inspect whether charging starts at the power you need.

## Side-by-side

| Question | Qi2 Certified | Apple MagSafe |
| --- | --- | --- |
| What is it? | Interoperable magnetic inductive charging standard | Apple magnetic charging/accessory ecosystem for supported iPhones |
| Phone requirement | Qi2 Certified phone or compatible accessory; check phone instructions | Supported iPhone; check Apple’s compatibility list |
| Charger requirement | Qi2 Certified charger; verify advertised power profile | MagSafe-compatible or Apple MagSafe charger; verify output |
| Magnetic alignment | Standardized magnetic arrays and guidance on certified products | Magnetic array aligns phone on supported iPhones |
| Cases | Test exact case; magnetic shielding and thickness can affect charging | Check Apple’s case guidance and exact case construction |
| Charging power | Verify actual negotiated power; certification does not mean every model delivers one fixed wattage | Verify charger, phone, case, and actual conditions; do not assume every combination reaches maximum |
| Accessory attachment | Some Qi2 products target charging; accessory attachment depends on product support | MagSafe accessories require correct physical and magnetic compatibility; charging is not automatic |
| What it does not prove | It does not prove USB4, Thunderbolt, faster wired charging, or 3-in-1 station features | It does not make non-MagSafe phones compatible or prove a 3-in-1 station’s extra features |

## What Qi2 means

Qi2’s core purpose is to make **magnetic inductive charging interoperable across certified phones, chargers, and accessories**. Certification can reduce alignment problems and compatibility guesswork, but it does not replace checking:

- supported iPhone / phone model;
- Qi2 Certified charging power profile;
- orientation (often portrait vs landscape for phone charging);
- case thickness, magnetic shielding, and metal;
- whether the product is phone-only, a stand, a power bank, or a 3-in-1 station;
- whether extra earpiece and watch charging are included or separate;
- cable, adapter, regional plug, and input power.

The **BASEUS Qi2 Magnetic Power Bank 10000mAh 15W Wireless** in the catalogue can be checked as a portable Qi2 charging option. Confirm its certification, supported phone list, orientation, cases, actual output, and included inputs before assuming it replaces a desktop charger or a 3-in-1 station.

## What MagSafe means

On supported iPhones, **MagSafe** combines magnetic attachment with charging and accessory alignment. Apple MagSafe chargers and accessories are not interchangeable simply because both contain magnets. Check:

- whether your iPhone supports MagSafe;
- whether the charger says MagSafe-compatible or Qi2 Certified;
- supported charging power;
- accessory type: charger, stand, wallet, mount, battery, earpiece/watch station, or magnetic holder;
- whether your case is Apple-approved or tested with the accessory;
- cable and plug requirements.

A **magnetic phone holder** can hold a phone without charging it. A Qi2 charger can charge a phone without necessarily attaching an earpiece or watch. Keep those capabilities separate. See [Ultimate Qi2 MagSafe & Thunderbolt 4 Desk Setup](/guides/ultimate-magsafe-desk-setup).

## Which should you choose?

### Choose Qi2 Certified when

- you want a certified interoperable magnetic charging baseline;
- your phone lists Qi2 support;
- you want to reduce alignment friction;
- you will test your actual case;
- you want a standalone or portable charger and don’t require Apple-only accessories.

### Choose MagSafe when

- you use a supported iPhone;
- you want Apple MagSafe accessories or ecosystem compatibility;
- your case and phone are known to work;
- you need only documented phone charging and don’t require Qi2 interoperability.

### Choose a simpler wired charger when

- your phone does not support Qi2 or MagSafe;
- you need fastest documented wired charging;
- magnetic accessories are irrelevant;
- your case blocks wireless charging;
- you prefer fewer compatibility checks.

**Qi2 vs MagSafe is often not “which is better”; it is which certified standard your phone, charger, case, and accessory all support.**

## Who this is for

- iPhone owners checking Qi2 Certified vs MagSafe Certified chargers;
- buyers adding a standalone, foldable, portable, or desk magnetic charger;
- users with a case who need to verify charging still starts;
- people evaluating a 3-in-1 station but needing to verify earpiece, watch, and phone claims separately.

## Alternatives

- **Wired USB-C charging:** simpler when magnetic charging isn’t supported.
- **Standard Qi wireless charging:** useful when magnetic alignment isn’t required; verify power and case.
- **Apple MagSafe charger:** useful when you want Apple ecosystem compatibility.
- **Qi2 Certified charger:** useful when you want interoperable magnetic charging.
- **Separate chargers:** clearer when phone, earpiece, watch, and laptop needs differ.
- **Magnetic holder only:** useful for holding a phone, not charging it.

Related reading: [Best GaN III Fast Chargers](/guides/best-gan-chargers-2026), [Best 100W MacBook Charger](/guides/best-100w-macbook-charger), [Asymmetric Monitor Light Bar](/guides/monitor-light-bar-guide).

## Purchase checklist

1. Confirm your exact phone model and case.
2. Confirm Qi2 Certified and/or MagSafe compatibility.
3. Confirm supported phone list, not just marketing language.
4. Confirm charging power and actual conditions; don’t infer output from certification alone.
5. Confirm orientation, alignment, and magnetic array placement.
6. Confirm case thickness, metal shielding, wallet, mount, or protective case effects.
7. Confirm standalone charging vs 3-in-1 phone + earpiece + watch.
8. Confirm stand type, height, foldability, and phone orientation.
9. Confirm included cable, adapter, plug region, and input power.
10. Confirm whether you need wired fast charging in addition.
11. Confirm return policy and regional model.

## FAQ

### Is Qi2 MagSafe-compatible charging the same as Apple MagSafe?

Not always. **Qi2 Certified** products can be designed for compatibility with MagSafe on supported iPhones, but verify phone list, cases, charging power, orientation, and accessory support. “MagSafe-compatible” by name alone is weaker evidence than certification plus instructions.

### Does Qi2 Certified mean 15W?

No. Verify the advertised charging power profile, phone capability, charger output, case, and actual conditions. Do not infer a fixed result from Qi2 certification alone.

### Will my case work?

Test it. Case thickness, magnetic shielding, metal, wallets, mounts, and protective inserts can affect charging and accessory attachment. Check the case instructions.

### Does Qi2 include earpiece and watch charging?

Only if the specific product says it is a 3-in-1 station with those features. Qi2 phone charging does not automatically imply separate earpiece or watch charging.

### Do I need both Qi2 and MagSafe?

You need at least one charger standard supported by your phone. Qi2 Certified MagSafe-compatible products may cover both; otherwise choose MagSafe or Qi2 based on your phone and accessory requirements.
',
  '2026-12-10'::timestamptz,
  '2026-12-17'::timestamptz,
  'VoltEdge Editorial',
  'Editorial Team',
  'power-charging',
  'https://images.unsplash.com/photo-1636703781902-4d346f5c7407?auto=format&fit=crop&w=1200&q=80',
  '5 min read',
  '["baseus-qi2-magnetic-power-bank-10000mah-15w-wireless"]'::jsonb
)
on conflict (slug) do update set
  title = excluded.title,
  excerpt = excluded.excerpt,
  content = excluded.content,
  published_at = excluded.published_at,
  updated_at = excluded.updated_at,
  author = excluded.author,
  author_role = excluded.author_role,
  category = excluded.category,
  cover_image = excluded.cover_image,
  reading_time = excluded.reading_time,
  featured_products = excluded.featured_products;

insert into public.guides (
  slug, title, excerpt, content, published_at, updated_at, author, author_role,
  category, cover_image, reading_time, featured_products
) values (
  'thunderbolt-4-vs-usb4',
  'Thunderbolt 4 vs USB4: Buying Checklist for USB-C Docks and Cables',
  'A precise comparison of USB4 and Thunderbolt 4 data, display, power, cable, host, and dock requirements, with alternatives and purchase checks.',
  '
## Short answer

**USB4** is a USB transport protocol. **Thunderbolt 4** is a certification/protocol family built around USB4-class connectivity with **minimum performance requirements**. In common 40Gbps discussions:

- **USB4** can support **20Gbps** or **40Gbps** operation, depending on version/profile;
- **Thunderbolt 4** certification targets **40Gbps** and defined minimums;
- **Thunderbolt 4 does not mean every USB4 device is Thunderbolt 4**;
- **USB4 does not by itself prove Thunderbolt 4, display bandwidth, PCIe tunneling, or charging power**.

Check **host**, **dock**, **cable**, **display**, **peripheral**, **power**, **operating system**, and **exact model certification**. A USB-C connector only tells you connector shape.

## Feature comparison

| Requirement | USB4 | Thunderbolt 4 |
| --- | --- | --- |
| Connector | USB-C for USB4 host/dock scenarios | USB-C |
| Data rate | Version/profile dependent; commonly 20Gbps or 40Gbps | Certified 40Gbps |
| USB4 relationship | Protocol itself | Built on USB4-class transport; stronger minimums |
| Certification | Check USB-IF certification and supported version/profile | Check Intel / USB-IF Thunderbolt certification on exact model |
| PCIe tunneling | Optional / version- and device-dependent; verify | Required certified minimums; verify actual device |
| DisplayPort tunneling | Version- and device-dependent; verify outputs | Certified minimums; verify actual monitor path |
| Display output | Check host + dock + display + cable + bandwidth | Check supported displays, resolutions, refresh, chaining, and daisy-chaining |
| USB peripheral support | Check ports, speeds, and shared bandwidth | Check hubs, SSDs, Ethernet, audio, webcam, keyboard, mouse |
| Charging | Separate requirement; check PD output and passthrough | Separate requirement; check PD output and passthrough; certified minimums depend on device class |
| Cable | Check data rate, length, PD rating, connector | Check Thunderbolt-certified cable vs USB4 cable; check PD rating separately |
| Host port | Confirm USB4 version/profile | Confirm Thunderbolt generation, not just USB-C |
| Dock | Confirm supported protocols and outputs | Confirm Thunderbolt 4 certification and supported outputs |

### Naming caution

Do not treat `USB4 Gen 2`, `USB4 Gen 3`, `USB4 20Gbps`, `USB4 40Gbps`, `USB-C`, `Thunderbolt 3`, `Thunderbolt 4`, `USB4`, or marketing shorthand as interchangeable. Check which name the vendor means. Cable labels can differ by region and standards revision; match certification rather than color. Thunderbolt 3 and Thunderbolt 4 are not the same as Thunderbolt 5; check host and peripheral generation.

## Data

### What does 40Gbps mean?

It is the advertised maximum transport rate under supported conditions. It does **not** mean every USB device transfers at 40Gbps, every display uses full bandwidth, or total peripheral throughput equals 40Gbps simultaneously. Host, cable, dock, peripheral, drivers, encryption, protocol overhead, shared lanes, and workload matter.

### USB4 vs Thunderbolt 4

A USB4 40Gbps device may support less than full PCIe, display, or minimum charging capability. A Thunderbolt 4-certified device claims a defined minimum feature set, but still requires checking your actual displays, peripherals, cables, host port, and operating system. Certification does not add hardware outputs that aren’t present.

### What USB4 doesn’t prove

USB4 alone does not prove:

- Thunderbolt certification;
- 40Gbps operation;
- external NVMe SSD enclosure compatibility;
- DisplayPort alt-mode outputs;
- dual 4K / high-refresh displays;
- Ethernet speed;
- USB-C charging output;
- Mac support or Windows support;
- Linux compatibility.

## Displays

Check every link in the display chain:

1. Host GPU / USB-C port output.
2. Host port protocol version.
3. Dock certification and input connection.
4. Dock output type: DisplayPort, HDMI, USB-C, Thunderbolt.
5. Dock output version and bandwidth.
6. Cable type and length.
7. Display native resolution and refresh rate.
8. Display input version and supported timings.
9. Whether displays are driven separately or share bandwidth.
10. Whether displays are chained / daisy-chained.
11. Adapters, if any.
12. Drivers / firmware.

**Examples to verify, not assumptions:** dual 4K 60Hz, 4K 120Hz, 4K 144Hz, 5K, 6K, 8K, 1440p 240Hz, or high-refresh gaming output. A “4K” display does not specify refresh; a “40Gbps” label does not guarantee a particular 4K refresh mode. Check the exact resolution + refresh + color + chroma requirements.

## Peripherals

Before choosing a hub or dock, list what must connect:

- external SSD / NVMe;
- hard drive;
- USB-A device;
- USB-C device;
- SD / microSD reader;
- Ethernet and required speed;
- audio / DAC;
- webcam;
- keyboard and mouse;
- additional USB-C PD charging;
- DisplayPort / HDMI output;
- serial / industrial peripheral;
- Thunderbolt peripheral.

Check per-port speed, shared bandwidth, port count, physical layout, powered vs unpowered operation, driver support, and whether a downstream hub limits upstream ports.

**Catalog checks:** The **BASEUS 160W 15-in-1 USB-C Hub with 2 HDMI 4K** can be checked for its actual USB-C PD input, PD passthrough, shared output, USB-A/USB-C data ports, HDMI count/version, SD reader, Ethernet, audio, DisplayPort/Thunderbolt support, and total bandwidth. Its name alone proves only USB-C + HDMI outputs, not Thunderbolt 4. The **PD 240W cable** can be checked for PD current/voltage rating, but charging requires a compatible charger; cable speed and charging rating are separate. Confirm both are appropriate for your host.

## Power

Power delivery is independent of data speed. Check separately:

- charger output per relevant port;
- charger total output and shared power;
- hub/dock PD input wattage;
- PD passthrough output;
- PD version/profiles;
- cable PD current/voltage rating;
- laptop maximum input;
- output to peripherals / downstream charging;
- total shared load;
- regional charger model.

A **240W cable** does not create 240W. A **160W hub** does not guarantee 160W PD passthrough. A **Thunderbolt 4** label does not guarantee enough charging for your laptop. See [Best 100W MacBook Charger](/guides/best-100w-macbook-charger) for matching a MacBook’s 100W requirement.

## Cables

Choose a cable that satisfies **both** requirements:

### Data

- USB4 20Gbps vs USB4 40Gbps;
- Thunderbolt 3 vs Thunderbolt 4 certification;
- display bandwidth;
- length;
- active vs passive;
- connector type;
- regional certification.

### Charging

- PD current/voltage rating;
- required wattage;
- cable construction;
- connector;
- length.

A short Thunderbolt cable doesn’t always support every PD profile; a PD charging cable doesn’t always support USB4. Check both labels. When in doubt, use cables and adapters listed/supported by host, dock, and peripheral vendors.

## Host ports

Do not assume every USB-C port on a laptop has the same capability. Check whether each port supports:

- USB4 / Thunderbolt;
- DisplayPort alt mode;
- USB-C PD charging input;
- PD output;
- data speed;
- dual-lane vs single-lane operation;
- display output;
- sleep/wake behavior;
- peripheral boot;
- which ports share bandwidth.

Apple, Windows, and Linux devices can differ. Check operating-system requirements, drivers, firmware, and dock certification lists. macOS support does not prove Windows support, or vice versa.

## Which should you choose?

### Choose a basic USB-C hub when

- you only need USB-A, SD, HDMI, or one display;
- data speed isn’t demanding;
- 4K 60Hz or simpler outputs suffice;
- charging is separate;
- your host port doesn’t support USB4 / Thunderbolt.

### Choose USB4 when requirements are confirmed

- host and peripheral support USB4;
- you need 20Gbps or 40Gbps as documented;
- display requirements are confirmed;
- Thunderbolt-specific minimums aren’t required;
- price / simplicity matter.

### Choose Thunderbolt 4 when requirements are confirmed

- host, dock, cables, and peripherals are certified;
- you need the guaranteed feature minimums;
- you need 40Gbps plus confirmed display, PCIe, and hub requirements;
- shared bandwidth and displays have been checked;
- your actual host port supports it.

### Keep separate adapters / peripherals when

- one dock can’t meet display + data + power + port count;
- shared bandwidth is insufficient;
- regional or connector conversion is needed;
- simpler components are cheaper or more reliable.

Related reading: [Ultimate Qi2 MagSafe & Thunderbolt 4 Desk Setup](/guides/ultimate-magsafe-desk-setup), [Monitor Light Bar](/guides/monitor-light-bar-guide), [Best GaN III Fast Chargers](/guides/best-gan-chargers-2026).

## Purchase checklist

1. Confirm exact host model and port.
2. Confirm USB4 or Thunderbolt version.
3. Confirm host + peripheral + dock + cable certification.
4. Confirm data rate.
5. Confirm PCIe and DisplayPort tunneling.
6. Confirm display count, outputs, resolution, refresh, chaining, bandwidth.
7. Confirm peripheral types, per-port speed, shared load, powered operation.
8. Confirm Ethernet, SD, audio, USB-A, USB-C, and downstream hub needs.
9. Confirm PD input, output, passthrough, profiles, wattage.
10. Confirm PD + data cable requirements and length.
11. Confirm drivers, firmware, operating system, sleep/wake.
12. Confirm return policy and regional model.

## FAQ

### Is Thunderbolt 4 just USB4 at 40Gbps?

Not only. Thunderbolt 4 is a certification with defined minimum requirements built around USB4-class transport; USB4 can exist at lower capabilities. Check PCIe, display, charging, cable, and hub requirements separately.

### Does USB4 support 40Gbps?

USB4 can support 40Gbps operation when version, host, cable, device, and conditions allow. It can also support lower-speed operation. Check `USB4 20Gbps` vs `USB4 40Gbps`, profiles, and actual peripheral.

### Is every Thunderbolt 4 cable a charging cable?

No. Check separate USB-C PD current/voltage rating. Thunderbolt data certification does not replace charging certification.

### Can one Thunderbolt 4 cable carry displays, data, and power?

It can when host, dock, display, cable, PD charging, bandwidth, and output requirements all match. It is not automatic; verify display count, resolution, refresh, power wattage, length, and adapters.

### Is a USB-C port enough?

No. USB-C describes connector shape. Check protocol version, alternate modes, PD, data speed, display output, host limitations, and certification.
',
  '2026-12-10'::timestamptz,
  '2026-12-17'::timestamptz,
  'VoltEdge Editorial',
  'Editorial Team',
  'desk-setup',
  'https://ae-pic-a1.aliexpress-media.com/kf/S4d7ac92855a44fb58842b09319e18581z.png',
  '7 min read',
  '["baseus-160w-15-in-1-usb-c-hub-with-2-hdmi-4k","pd-240w-usb-c-data-transfer-fast-charging-cable-180-360-rotation-phone-charge-cord-for-iphone-16-17-type-c-devices-black"]'::jsonb
)
on conflict (slug) do update set
  title = excluded.title,
  excerpt = excluded.excerpt,
  content = excluded.content,
  published_at = excluded.published_at,
  updated_at = excluded.updated_at,
  author = excluded.author,
  author_role = excluded.author_role,
  category = excluded.category,
  cover_image = excluded.cover_image,
  reading_time = excluded.reading_time,
  featured_products = excluded.featured_products;

insert into public.guides (
  slug, title, excerpt, content, published_at, updated_at, author, author_role,
  category, cover_image, reading_time, featured_products
) values (
  'ultimate-magsafe-desk-setup',
  'Ultimate Qi2 MagSafe & Thunderbolt 4 Desk Setup Blueprint (2026 Edition)',
  'How to reduce cable clutter with a Thunderbolt 4 / USB4 dock, Qi2 magnetic charging, and a considered desktop layout.',
  '
## The One-Cable Workstation Philosophy

A high-performing desk setup reduces cognitive friction. Every dangling dongle or slow 7.5W wireless charger steals focus. By anchoring your desk around a **40Gbps Thunderbolt 4 hub** and **Qi2 15W magnetic power**, you can dock your laptop in two seconds flat.

## Step 1: The Nerve Center (Thunderbolt 4 Docking)

When driving dual 4K 60Hz displays, a 2.5GbE NAS connection, and external NVMe scratch disks, standard 10Gbps USB-C hubs bottleneck immediately. Verify a hub''s USB4 / Thunderbolt certification, 40Gbps data rate, host power delivery, display outputs, and supported peripheral loads on the exact model. A USB-C port or a 160W name alone does not prove Thunderbolt 4 support; see [Thunderbolt 4 vs USB4](/guides/thunderbolt-4-vs-usb4).

## Step 2: Qi2 15W MagSafe Standby Mode

With the Wireless Power Consortium''s **Qi2 standard**, check whether a charger is **Qi2 Certified** for compatibility with MagSafe on supported iPhones. Placing a compatible phone on a suitable magnetic station can enable iOS StandBy mode, but verify orientation, cases, and actual charging power rather than assuming a fixed 15W result. See [Qi2 vs MagSafe](/guides/qi2-vs-magsafe).

## Step 3: Tactile Precision & Zero-Latency Input

Complete the surface aesthetic with a keyboard and pointing device that match your workflow. Verify receiver placement, wireless protocol, battery life, firmware, and whether the receiver belongs in the monitor or dock.

## Compatibility Checklist Before Buying

### Phone and stand

- Confirm iPhone MagSafe or Qi2 Certified status; ordinary magnetic cases are not enough.
- Check charging power, case compatibility, and the stand''s phone orientation and height.
- Test mounting and removal with your actual case rather than relying on magnet strength alone.

### Laptop and dock

- Check your laptop''s USB4 / Thunderbolt generation, USB-C PD input wattage, display outputs, and recommended dock certification.
- Verify display count, per-display resolution and refresh rate, external storage, Ethernet, and total peripheral requirements.
- Budget host power delivery separately from data bandwidth; a 40Gbps dock cannot create charging power the laptop or adapter cannot provide.

### Cable and desk

- Confirm cable connector type, direction, generation, length, PD rating, display alt-mode needs, and ferromagnetic or environmental restrictions if relevant.
- Leave clear cable routing and avoid covering ventilation or blocking a stand''s magnetic alignment.
- Add a keyboard and pointing-device layout that matches your actual workflow; faster input does not help if ergonomics are poor.

The core is restraint: add components only when they remove a real bottleneck. A lighter guide to illumination is [Asymmetric Monitor Light Bar](/guides/monitor-light-bar-guide); charging alternatives are covered in [Best GaN III Fast Chargers](/guides/best-gan-chargers-2026).

## FAQ

### Is Qi2 MagSafe-compatible charging the same as Apple MagSafe?

Qi2 Certified chargers are designed for compatibility with MagSafe on supported iPhones, but check Apple''s supported phone list, charging power, cases, and alignment. A product merely having magnets is not sufficient.

### Can one Thunderbolt 4 cable carry displays, data, and power?

Thunderbolt 4 supports video, data, and PD over a compatible cable, but actual display count, resolution, refresh rate, power wattage, and length depend on host, dock, display, cable, and adapter. Verify each link in the chain.

### Do I need both a Qi2 station and a separate phone charger?

Not necessarily. If a Qi2 station charges your phone at your required power and location, it can replace a separate phone charger. Keep another charger only when travel, sharing, or power needs justify it.
',
  '2026-01-22'::timestamptz,
  '2026-12-17'::timestamptz,
  'Elena Rostova',
  'Workspace Architect & Industrial Designer',
  'desk-setup',
  'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=1200&q=80',
  '3 min read',
  '["baseus-qi2-magnetic-power-bank-10000mah-15w-wireless","ugreen-160w-smart-display-gan-charger-with-retractable-cable-pd-3-1-qc4-0-eu-foldable-for-macbook-pro-laptop-iphone-18","baseus-160w-15-in-1-usb-c-hub-with-2-hdmi-4k"]'::jsonb
)
on conflict (slug) do update set
  title = excluded.title,
  excerpt = excluded.excerpt,
  content = excluded.content,
  published_at = excluded.published_at,
  updated_at = excluded.updated_at,
  author = excluded.author,
  author_role = excluded.author_role,
  category = excluded.category,
  cover_image = excluded.cover_image,
  reading_time = excluded.reading_time,
  featured_products = excluded.featured_products;

-- ----------------------------------------------------------------------------
-- 10. Seed: guide_views
-- ----------------------------------------------------------------------------
insert into public.guide_views (guide_slug, views)
values ('ultimate-magsafe-desk-setup', 2)
on conflict (guide_slug) do update set views = greatest(public.guide_views.views, excluded.views);

insert into public.guide_views (guide_slug, views)
values ('monitor-light-bar-guide', 1)
on conflict (guide_slug) do update set views = greatest(public.guide_views.views, excluded.views);

-- ----------------------------------------------------------------------------
-- 11. Verification
-- ----------------------------------------------------------------------------
select 'products'   as table_name, count(*) as rows from public.products
union all select 'site_config', count(*) from public.site_config
union all select 'guides',      count(*) from public.guides
union all select 'guide_views', count(*) from public.guide_views;

commit;

