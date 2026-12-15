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
  updated_at   timestamptz not null default now()
);

-- Keep `CREATE TABLE IF NOT EXISTS` installs re-runnable on legacy databases.
alter table public.site_config
  add column if not exists affiliate_disclosure_text text not null
  default 'Prices and availability are subject to change without notice. We may earn a commission from purchases made through links on this site, at no additional cost to you. Please verify all details directly with the retailer before purchasing.';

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
  'power-charging',
  'COLMI R12 Smart Ring with Display, Health Tracking, 5ATM Waterproof',
  'Smart Ring with Built-in Display Screen The COLMI R12 Smart Ring features a built-in display screen for real-time tracking of health and activity data, offering a sleek and modern way to monitor your daily performance with ease.
Advanced Health Monitoring Capabilities Track key health metrics including Heart Rate Monitor, Blood Oxygen Monitor, Sleep Monitor, and Stress Monitor for comprehensive wellness insights throughout the day and night.
5 ATM Waterproof for All-Day Wear With a 5 ATM waterproof rating, the COLMI R12 is designed to withstand water exposure during swimming, showering, or intense workouts, making it ideal for active lifestyles.',
  '["https://ae-pic-a1.aliexpress-media.com/kf/A83516346db4c4d49a8a1cc15392ee8a4b.jpg","https://ae-pic-a1.aliexpress-media.com/kf/Sbe8d9647519848bf8e703b5662854f97P.jpg?has_lang=1&ver=2_220x220q75.jpg_.avif","https://ae-pic-a1.aliexpress-media.com/kf/S237d72b96e0c4b90b4fe724ba3892962P.jpg?has_lang=1&ver=2_220x220q75.jpg_.avif","https://ae-pic-a1.aliexpress-media.com/kf/Se96178a1f885472ca4cb609ffb6bea09l.jpg?has_lang=1&ver=2_220x220q75.jpg_.avif"]'::jsonb,
  '[]'::jsonb,
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":64.98,"originalPrice":79.98,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256808306700569.html%253Fspm%253Da2g0o.productlist.main.23.2a476d9e0sSNPX%2526algo_pvid%253Df94141a9-a9ba-41d2-abf3-79f4e0ae8013%2526algo_exp_id%253Df94141a9-a9ba-41d2-abf3-79f4e0ae8013-22%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%252522428%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522fromPage%252522%25253A%252522search%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%25252179.98%25252164.98%252521%252521%25252179.98%25252164.98%252521%25254021030dcd17959941027751824e1031%25252112000045633133225%252521sea%252521US%2525210%252521ABX%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A44362002%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165384%2526curPageLogUid%253Dby7M2f3tiVGd%2526utparam-url%253Dscene%25253Asearch%25257Cquery_from%25253A%25257Cx_object_id%25253A1005008493015321%25257C_p_origin_prod%25253A","inStock":true}]'::jsonb,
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
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":18.23,"originalPrice":19.32,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256812402633714.html%253Fspm%253Da2g0o.detail.pcDetailTopMoreOtherSeller.3.27617d95myh549%2526gps-id%253DpcDetailTopMoreOtherSeller%2526scm%253D1007.40050.354490.0%2526scm_id%253D1007.40050.354490.0%2526scm-url%253D1007.40050.354490.0%2526pvid%253D7f670b15-bd19-423d-ab80-c9c8551ac6ac%2526_t%253Dgps-id%25253ApcDetailTopMoreOtherSeller%25252Cscm-url%25253A1007.40050.354490.0%25252Cpvid%25253A7f670b15-bd19-423d-ab80-c9c8551ac6ac%25252Ctpp_buckets%25253A668%2525232846%2525238115%2525232000%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%25252230%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522sceneId%252522%25253A%25252230050%252522%25252C%252522fromPage%252522%25253A%252522recommend%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%25252119.32%2525211.09%252521%252521%252521128.01%2525217.19%252521%25254021613a6017959932620694744e0eb9%25252112000058789360469%252521rec%252521US%252521%252521ABXZ%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A44362002%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165391%2526utparam-url%253Dscene%25253ApcDetailTopMoreOtherSeller%25257Cquery_from%25253A%25257Cx_object_id%25253A1005012588948466%25257C_p_origin_prod%25253A","inStock":true}]'::jsonb,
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
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":13.61,"originalPrice":43.4,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256813421596721.html%253Fspm%253Da2g0o.detail.pcDetailTopMoreOtherSeller.12.6bca687c6A8MGG%2526gps-id%253DpcDetailTopMoreOtherSeller%2526scm%253D1007.40050.354490.0%2526scm_id%253D1007.40050.354490.0%2526scm-url%253D1007.40050.354490.0%2526pvid%253Dcfd42b46-c18c-4a4d-8289-bfffdf1001f4%2526_t%253Dgps-id%25253ApcDetailTopMoreOtherSeller%25252Cscm-url%25253A1007.40050.354490.0%25252Cpvid%25253Acfd42b46-c18c-4a4d-8289-bfffdf1001f4%25252Ctpp_buckets%25253A668%2525232846%2525238116%2525232002%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%25252217%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522sceneId%252522%25253A%25252230050%252522%25252C%252522fromPage%252522%25253A%252522recommend%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%25252143.40%25252113.61%252521%252521%252521287.64%25252190.21%252521%2525402103962917959924980044014e100a%25252112000061673150229%252521rec%252521US%252521%252521ABXZ%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A44362002%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165384%2526utparam-url%253Dscene%25253ApcDetailTopMoreOtherSeller%25257Cquery_from%25253A%25257Cx_object_id%25253A1005013607911473%25257C_p_origin_prod%25253A","inStock":true}]'::jsonb,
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
  'power-charging',
  'AI Camera Headphones 8MP HD Recording Smart AI Translation Ear Hanging Air Conduction Earphones Bluetooth Outdoor Cycling Record',
  'Smart AI Translation Earphones with 8MP HD Recording Experience real-time language translation with AI camera headphones featuring 8MP HD recording. Perfect for travelers and multilingual users, this device captures audio and video with clarity and precision.
Wireless Bluetooth 5.3 Connectivity Enjoy seamless audio streaming with Bluetooth wireless technology. The air conduction earphone design ensures clear sound transmission without blocking your ears, ideal for outdoor and active use.',
  '["https://ae-pic-a1.aliexpress-media.com/kf/S74a37cec60334acd940d324d151b44e2J.png_220x220.png_.avif","https://ae-pic-a1.aliexpress-media.com/kf/S0f9a3678c5f740eeb3837bc8c4fad41aT.png_220x220.png_.avif","https://ae-pic-a1.aliexpress-media.com/kf/S629d7517ec1646fc948f78a78bc07fb54.jpg_220x220q75.jpg_.avif"]'::jsonb,
  '[{"label":"Connectivity","value":"Bluetooth","highlight":true}]'::jsonb,
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":30.72,"originalPrice":75.92,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256812387397792.html%253Fspm%253Da2g0o.productlist.main.62.4f365ba57ZBoEl%2526algo_pvid%253D4535696b-7a74-441b-ae3a-3e2177328558%2526algo_exp_id%253D4535696b-7a74-441b-ae3a-3e2177328558-59%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%252522492%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522fromPage%252522%25253A%252522search%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%25252175.92%25252130.72%252521%252521%252521503.10%252521203.56%252521%2525402101528c17959888147692620e0f35%25252112000058755156633%252521sea%252521US%2525210%252521ABX%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A62eb6dd8%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165389%2526curPageLogUid%253D1ZAHElsgHF1x%2526utparam-url%253Dscene%25253Asearch%25257Cquery_from%25253A%25257Cx_object_id%25253A1005012573712544%25257C_p_origin_prod%25253A%2526_gl%253D1%252Aahoouw%252A_gcl_au%252AOTIxMzYzMDQ3LjE3OTU3MTYxMDc.%252A_ga%252ANzYzOTk0ODYuMTc5NDM0MzA5OQ..%252A_ga_VED1YSGNC7%252AczE3OTU5OTEzMTYkbzE4JGcwJHQxNzk1OTkxMzE2JGo2MCRsMCRoMA..","inStock":true}]'::jsonb,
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
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":8.88,"originalPrice":9.97,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256813037347039.html%253Fspm%253Da2g0o.detail.pcDetailTopMoreOtherSeller.1.606c452d186iOz%2526gps-id%253DpcDetailTopMoreOtherSeller%2526scm%253D1007.40050.354490.0%2526scm_id%253D1007.40050.354490.0%2526scm-url%253D1007.40050.354490.0%2526pvid%253D8c9fc706-bcdd-46c3-9650-230993ce2f9e%2526_t%253Dgps-id%25253ApcDetailTopMoreOtherSeller%25252Cscm-url%25253A1007.40050.354490.0%25252Cpvid%25253A8c9fc706-bcdd-46c3-9650-230993ce2f9e%25252Ctpp_buckets%25253A668%2525232846%2525238112%2525231997%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%25252237%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522sceneId%252522%25253A%25252230050%252522%25252C%252522fromPage%252522%25253A%252522recommend%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%2525219.97%2525211.09%252521%252521%25252166.04%2525217.18%252521%2525400b88ab8a17959907798375658e10be%25252112000060564647245%252521rec%252521US%252521%252521ABXZ%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A44362002%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165391%2526utparam-url%253Dscene%25253ApcDetailTopMoreOtherSeller%25257Cquery_from%25253A%25257Cx_object_id%25253A1005013223661791%25257C_p_origin_prod%25253A","inStock":true}]'::jsonb,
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
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":12.52,"originalPrice":22.16,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256812581194249.html%253Fspm%253Da2g0o.productlist.main.24.4f365ba57ZBoEl%2526aem_p4p_detail%253D2026112913465416749900379004000002848794%2526algo_pvid%253D4535696b-7a74-441b-ae3a-3e2177328558%2526algo_exp_id%253D4535696b-7a74-441b-ae3a-3e2177328558-23%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%25252216%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522fromPage%252522%25253A%252522search%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%25252122.16%25252112.52%252521%252521%252521146.84%25252182.96%252521%2525402101528c17959888147692620e0f35%25252112000059321534850%252521sea%252521US%2525210%252521ABX%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A62eb6dd8%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165391%2526curPageLogUid%253DUDuRE0Evq0f3%2526utparam-url%253Dscene%25253Asearch%25257Cquery_from%25253A%25257Cx_object_id%25253A1005012767509001%25257C_p_origin_prod%25253A%2526search_p4p_id%253D2026112913465416749900379004000002848794_6%2526_gl%253D1%252A181t9m3%252A_gcl_au%252AOTIxMzYzMDQ3LjE3OTU3MTYxMDc.%252A_ga%252ANzYzOTk0ODYuMTc5NDM0MzA5OQ..%252A_ga_VED1YSGNC7%252AczE3OTU5ODc5NDIkbzE3JGcxJHQxNzk1OTg4ODIxJGo1NCRsMCRoMA..","inStock":true}]'::jsonb,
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
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":17.2,"originalPrice":18.29,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256812972132063.html%253Fspm%253Da2g0o.productlist.main.24.3e6e3dcdlUfdGx%2526aem_p4p_detail%253D202611290810169124706886923650002112968%2526algo_pvid%253D012432b1-a626-4947-9f18-fe64bd942d19%2526algo_exp_id%253D012432b1-a626-4947-9f18-fe64bd942d19-31%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%252522168%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522orig_sl_item_id%252522%25253A%2525221005013158446815%252522%25252C%252522orig_item_id%252522%25253A%2525221005013230906513%252522%25252C%252522fromPage%252522%25253A%252522search%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%25252118.29%2525211.09%252521%252521%252521121.22%2525217.26%252521%2525402101d33417959686166085507e0fb5%25252112000060366991292%252521sea%252521US%2525210%252521ABX%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A44362002%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165389%2526curPageLogUid%253DAsWHrDqq2c3O%2526utparam-url%253Dscene%25253Asearch%25257Cquery_from%25253A%25257Cx_object_id%25253A1005013158446815%25257C_p_origin_prod%25253A1005013230906513%2526search_p4p_id%253D202611290810169124706886923650002112968_8","inStock":true}]'::jsonb,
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
  '[{"storeName":"AliExpress US Direct","network":"aliexpress","advertiserId":"6378","price":8.46,"originalPrice":9.55,"url":"https://www.awin1.com/cread.php?awinmid=6378&awinaffid=3117636&ued=https%3A%2F%2Fs.click.aliexpress.com%2Fdeep_link.htm%3Faff_short_key%3D7M7IEmQnY%26af%3D%21%21%21id%21%21%21%26dp%3D%21%21%21awc%21%21%21%26cn%3D6378%26Afref%3D%21%21%21sitename%21%21%21%26sv1%3Daffiliate%26sv_campaign_id%3D%21%21%21id%21%21%21%26dl_target_url%3Dhttps%253A%252F%252Fwww.aliexpress.us%252Fitem%252F3256813429277968.html%253Fspm%253Da2g0o.productlist.main.25.3e6e3dcd66AX7E%2526algo_pvid%253D012432b1-a626-4947-9f18-fe64bd942d19%2526algo_exp_id%253D012432b1-a626-4947-9f18-fe64bd942d19-24%2526pdp_ext_f%253D%25257B%252522order%252522%25253A%2525222%252522%25252C%252522eval%252522%25253A%2525221%252522%25252C%252522fromPage%252522%25253A%252522search%252522%25257D%2526pdp_npi%253D6%252540dis%252521USD%2525219.55%2525211.09%252521%252521%25252163.30%2525217.20%252521%2525402101d33417959686166085507e0fb5%25252112000061656816780%252521sea%252521US%2525210%252521ABX%2525211%2525210%252521n_tag%25253A-29910%25253Bd%25253A44362002%25253Bm03_new_user%25253A-29895%25253BpisId%25253A5000000218165384%2526curPageLogUid%253DzltGtI2EXasi%2526utparam-url%253Dscene%25253Asearch%25257Cquery_from%25253A%25257Cx_object_id%25253A1005013615592720%25257C_p_origin_prod%25253A","inStock":true}]'::jsonb,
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
insert into public.site_config (id, announcement, hero, categories, affiliate_disclosure_text, updated_at)
values (
  'default',
  '{"visible":true,"primaryText":"Verified Awin Tech Deals","secondaryText":"Lab-Curated GaN III Chargers, Qi2 MagSafe & Thunderbolt 4 Gear (Updated 2026)","complianceText":"Direct Anker, UGREEN & AliExpress US Pricing","linkLabel":"FTC Disclosure","linkHref":"/legal/affiliate-disclosure"}'::jsonb,
  '{"badge":"2026 Hardware Benchmarks • GaN III & Qi2 Certified","headlinePrefix":"Power Your Desk With","headlineHighlight":"Next-Gen Silicon.","subheadline":"We test and curate high-density 160W GaN chargers, Qi2 15W foldable MagSafe stations, Ra98 asymmetric monitor light bars, and 40Gbps Thunderbolt 4 hubs—tracking live prices across UGREEN, Anker, and AliExpress US.","primaryCta":{"label":"Explore Verified Deals","href":"/catalog"},"secondaryCta":{"label":"Read Buying Guides","href":"/guides"},"stats":[{"value":"240W","label":"PD 3.1 Tested Standard","tone":"sky"},{"value":"100%","label":"Verified Awin Merchants","tone":"violet"},{"value":"auto","label":"Curated Daily Essentials","tone":"emerald"}],"mediaType":"video","mediaUrl":"/videos/hero-banner.mp4","posterUrl":"/images/hero/hero-banner.jpg"}'::jsonb,
  '[{"id":"power-charging","name":"GaN Power & MagSafe Charging","shortName":"Power & Charging","description":"High-density GaN III desktop chargers, Qi2 15W foldable MagSafe stands, and airline-safe 140W power banks.","iconName":"Zap","badgeText":"Up to 240W PD 3.1"},{"id":"desk-setup","name":"Ergonomic Desk & Workspace","shortName":"Desk Setup","description":"Asymmetric monitor light bars, Thunderbolt 4 docking stations, and CNC aluminum workspace organizers.","iconName":"Monitor","badgeText":"Productivity Boost"},{"id":"audio-edc","name":"Hi-Res Audio & Daily Carry","shortName":"Audio & EDC","description":"LDAC lossless wireless earbuds, planar magnetic IEMs, and ultra-compact USB-C DAC amplifiers.","iconName":"Headphones","badgeText":"Lossless & ANC"},{"id":"travel-car","name":"Travel Tech & MagSafe Car Mounts","shortName":"Travel & Car","description":"Active-cooling Peltier MagSafe car chargers, universal GaN travel adapters, and rugged SSD enclosures.","iconName":"Compass","badgeText":"Nomad Ready"}]'::jsonb,
  'Prices and availability are subject to change without notice. We may earn a commission from purchases made through links on this site, at no additional cost to you. Please verify all details directly with the retailer before purchasing.',
  '2026-11-27T15:38:06.971Z'::timestamptz
)
on conflict (id) do update set
  announcement = excluded.announcement,
  hero = excluded.hero,
  categories = excluded.categories,
  affiliate_disclosure_text = excluded.affiliate_disclosure_text,
  updated_at = excluded.updated_at;

-- ----------------------------------------------------------------------------
-- 9. Seed: guides (3 rows)
-- ----------------------------------------------------------------------------
insert into public.guides (
  slug, title, excerpt, content, published_at, updated_at, author, author_role,
  category, cover_image, reading_time, featured_products
) values (
  'best-gan-chargers-2026',
  'The Best GaN III Fast Chargers in 2026: Tested for Thermal Efficiency & PD 3.1',
  'We stress-tested the top 140W to 160W Gallium Nitride desktop chargers from UGREEN and Anker under sustained MacBook Pro & multi-device loads.',
  '## Why Silicon Chargers Are Obsolete in 2026

Gallium Nitride (**GaN III**) has fundamentally rewritten power electronics. By featuring a wider bandgap than traditional silicon, GaN transistors switch at dramatically higher frequencies with minimal heat dissipation. This allows a **160W 4-port charger** to fit in the palm of your hand while remaining cool under load.

## Understanding USB-C PD 3.1 (140W vs 100W)

Older USB Power Delivery 3.0 chargers maxed out at 20V/5A (100W). The Extended Power Range (**EPR**) introduced in **PD 3.1** scales voltage up to 28V/5A (**140W**) and even 48V/5A (**240W**).

| Feature | Legacy PD 3.0 | Next-Gen PD 3.1 (GaN III) |
| :--- | :--- | :--- |
| Max Single-Port Power | 100W (20V/5A) | 140W - 240W EPR |
| 16" MacBook Pro Fast Charge | No (Throttled under heavy load) | Yes (50% in 27 mins) |
| Thermal Monitoring | Basic Bi-Metal Cutoff | 238+ NTC Reads/Second |

## Top Pick: UGREEN Nexode Pro 160W

In our 3-hour continuous load test at 24°C ambient room temperature, the **UGREEN Nexode Pro 160W** sustained a full 140W output on USB-C1 without thermal throttling, peaking at 61.4°C on the outer shell—well below the UL safety ceiling of 77°C.

## How to Choose the Right Wattage for Your Setup

1. **Solo Ultrabook + Phone Users (65W–100W):** Ideal for MacBook Air, iPad Pro, and iPhone 16 Pro.
2. **Pro Creators & Dual-Device Desks (140W–160W):** Essential if you run a 16-inch MacBook Pro or Windows workstation alongside a tablet and smartphone.
3. **Mobile Engineers (250W Power Banks):** Pair your wall charger with a high-discharge PD 3.1 power bank like the **Anker Prime 27,650mAh** for untethered field work.',
  '2026-01-15'::timestamptz,
  '2026-02-20'::timestamptz,
  'Marcus Vance',
  'Senior Hardware Test Engineer',
  'power-charging',
  'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=1200&q=80',
  '6 min read',
  '["ugreen-nexode-pro-160w-gan-charger","anker-prime-27650mah-250w-power-bank","nomad-universal-140w-gan-world-travel-adapter"]'::jsonb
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
  'The optical science behind Ra98 CRI screenbars, zero-glare asymmetrical lenses, and bias lighting for preventing digital eye fatigue.',
  '## The Problem with Traditional Desk Lamps

Traditional desk lamps occupy valuable desk footprint and either shine light directly into your eyes or bounce harsh specular glare off your monitor coating. Simultaneously, staring at a bright monitor in a pitch-black room forces your pupils to constantly constrict and dilate, causing severe ocular fatigue.

## How Asymmetric Optics Work

A true **asymmetric monitor light bar** uses an internal curved reflector and prism cutoff lens to cast light forward at a strict **45-degree angle**.

* **0% Screen Glare:** Light rays pass parallel to the monitor glass, never hitting the display panel.
* **500–900 Lux Desk Illumination:** Floods your keyboard, notebook, and EDC tray with uniform illumination.
* **Rear Bias Backlight:** Softens the contrast ratio between your monitor and the wall behind it.

## Why Ra98 CRI Matters for Creatives

Color Rendering Index (**CRI**) measures how accurately a light source reveals true surface colors compared to natural midday sunlight (Ra100). Cheap LED strips hover around Ra80, making skin tones and print swatches look muddy. Choosing an **Ra98 High-CRI bar** like the **HaloBar Pro** ensures color-critical accuracy across your workspace.',
  '2026-02-01'::timestamptz,
  '2026-02-21'::timestamptz,
  'Marcus Vance',
  'Senior Hardware Test Engineer',
  'desk-setup',
  'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=1200&q=80',
  '5 min read',
  '["halo-pro-asymmetric-curved-monitor-light-bar","orbitkey-nest-v2-wireless-charging-desk-organizer","moondrop-dawn-pro-dual-cs43131-usb-dac-amp"]'::jsonb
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
  'How to eliminate cable clutter using a single 40Gbps Thunderbolt 4 cable, Qi2 15W magnetic stands, and CNC aluminum desktop acoustics.',
  '## The One-Cable Workstation Philosophy

A high-performing desk setup reduces cognitive friction. Every dangling dongle or slow 7.5W wireless charger steals focus. By anchoring your desk around a **40Gbps Thunderbolt 4 hub** and **Qi2 15W magnetic power**, you can dock your laptop in two seconds flat.

## Step 1: The Nerve Center (Thunderbolt 4 Docking)

When driving dual 4K 60Hz displays, a 2.5GbE NAS connection, and external NVMe scratch disks, standard 10Gbps USB-C hubs bottleneck immediately. The **UGREEN Revodok Max 213** provides a dedicated 40Gbps pipe plus 90W of host power delivery.

## Step 2: Qi2 15W MagSafe Standby Mode

With the Wireless Power Consortium''s **Qi2 standard**, third-party chargers now use the exact same Magnetic Power Profile (MPP) as official Apple MagSafe. Placing your phone horizontally on the **Anker MagGo 3-in-1 Qi2 Station** triggers iOS StandBy mode—turning your phone into a bedside or desk telemetry clock while charging at the full 15W ceiling.

## Step 3: Tactile Precision & Zero-Latency Input

Complete the surface aesthetic with a gasket-mounted CNC aluminum mechanical keyboard like the **Keychron Q1 Max**, operating over a dedicated 2.4GHz 1000Hz wireless receiver plugged directly into your monitor or dock.',
  '2026-01-22'::timestamptz,
  '2026-02-18'::timestamptz,
  'Elena Rostova',
  'Workspace Architect & Industrial Designer',
  'desk-setup',
  'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=1200&q=80',
  '7 min read',
  '["ugreen-revodok-max-213-thunderbolt-4-dock","anker-maggo-3-in-1-qi2-foldable-station","keychron-q1-max-qmk-wireless-mechanical-keyboard"]'::jsonb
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

