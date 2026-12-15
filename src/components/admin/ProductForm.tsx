'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Film,
  ImageIcon,
  Plus,
  Sparkles,
  Star,
  Ticket,
  Trash2,
} from 'lucide-react';
import { Product, ProductCategory, ReviewStatus, StoreOffer } from '@/types/product';
import { slugify, formatDecimalForInput, parseDecimal } from '@/lib/utils';
import { computeOfferDiscount } from '@/lib/pricing';
import {
  resolvePriceCheckedAt,
  toPriceCheckedDateInput,
} from '@/lib/products/utils';
import { VIDEO_HINT, parseVideoUrl } from '@/lib/video';
import { SafeImage } from '@/components/ui/SafeImage';
import { VideoEmbed } from '@/components/ui/VideoEmbed';
import { CouponBadge } from '@/components/ui/CouponBadge';
import { QuickImport } from './QuickImport';
import type { ScrapeResult } from '@/lib/scrape/types';
import {
  Banner,
  Button,
  Field,
  Panel,
  Select,
  TextArea,
  TextInput,
  Toggle,
  adminFetch,
} from './ui';

interface OfferDraft {
  storeName: string;
  network: StoreOffer['network'];
  advertiserId: string;
  price: string;
  originalPrice: string;
  url: string;
  inStock: boolean;
  /** Preserved from existing records; no longer edited in the form. */
  badge: '' | NonNullable<StoreOffer['badge']>;
  dealTag: string;
  tags: string[];
}

interface SpecDraft {
  label: string;
  value: string;
  highlight: boolean;
}

interface Draft {
  name: string;
  slug: string;
  brand: string | undefined;
  category: ProductCategory;
  shortDescription: string;
  description: string;
  images: string[];
  specs: SpecDraft[];
  offers: OfferDraft[];
  rating: string;
  reviewCount: string;
  featured: boolean;
  bestseller: boolean;
  visible: boolean;
  reviewStatus: ReviewStatus;
  sourceUrl: string;
  lastFetchedAt: string;
  priceCheckedAt: string;
  fetchWarnings: string[];
  promoCode: string;
  customDiscountBadge: string;
  videoUrl: string;
}

const EMPTY_OFFER: OfferDraft = {
  storeName: 'AliExpress US Direct',
  network: 'aliexpress',
  advertiserId: '6378',
  price: '',
  originalPrice: '',
  url: '',
  inStock: true,
  badge: '',
  dealTag: '',
  tags: [],
};

const DEAL_TAG_PRESETS = ['⚡ Flash Deal', 'Ends in 24h', 'Limited Stock'];

const MERCHANT_PRESETS: Record<string, { storeName: string; network: StoreOffer['network']; advertiserId: string }> = {
  aliexpress: { storeName: 'AliExpress US Direct', network: 'aliexpress', advertiserId: '6378' },
  ugreen: { storeName: 'UGREEN Official (Awin)', network: 'awin', advertiserId: '30112' },
  anker: { storeName: 'Anker Direct (Awin)', network: 'awin', advertiserId: '25419' },
};

function normaliseDecimalInput(value: string): string {
  // Normalize locale commas to dots in admin number inputs; display stays raw.
  return value.replace(/,/g, '.');
}

function offerTagFromOffer(offer: { network: StoreOffer['network']; storeName: string; url?: string }): string {
  if (offer.network === 'aliexpress') return 'aliexpress';
  if (offer.network === 'awin') return 'awin';
  return 'direct';
}

function toDraft(product?: Product | null): Draft {
  if (!product) {
    return {
      name: '',
      slug: '',
      brand: '',
      category: 'power-charging',
      shortDescription: '',
      description: '',
      images: [''],
      specs: [{ label: '', value: '', highlight: true }],
      offers: [{ ...EMPTY_OFFER }],
      rating: '4.8',
      reviewCount: '0',
      featured: false,
      bestseller: false,
      visible: true,
      reviewStatus: 'published',
      sourceUrl: '',
      lastFetchedAt: '',
      priceCheckedAt: toPriceCheckedDateInput(new Date().toISOString()),
      fetchWarnings: [],
      promoCode: '',
      customDiscountBadge: '',
      videoUrl: '',
    };
  }

  return {
    name: product.name,
    slug: product.slug,
    brand: product.brand ?? '',
    category: product.category,
    shortDescription: product.shortDescription,
    description: product.description ?? '',
    images: product.images.length > 0 ? [...product.images] : [''],
    specs:
      product.specs.length > 0
        ? product.specs.map((spec) => ({ ...spec, highlight: Boolean(spec.highlight) }))
        : [{ label: '', value: '', highlight: true }],
    offers: product.offers.map((offer) => ({
      storeName: offer.storeName,
      network: offer.network,
      advertiserId: offer.advertiserId ?? '',
      price: formatDecimalForInput(offer.price),
      originalPrice: offer.originalPrice != null ? formatDecimalForInput(offer.originalPrice) : '',
      url: offer.url,
      inStock: offer.inStock,
      badge: offer.badge ?? '',
      dealTag: offer.dealTag ?? '',
      tags: offer.tags ?? [offerTagFromOffer(offer)],
    })),
    rating: formatDecimalForInput(product.rating),
    reviewCount: formatDecimalForInput(product.reviewCount),
    featured: Boolean(product.featured),
    bestseller: Boolean(product.bestseller),
    visible: product.visible !== false,
    reviewStatus: product.reviewStatus ?? 'published',
    sourceUrl: product.sourceUrl ?? '',
    lastFetchedAt: product.lastFetchedAt ?? '',
    priceCheckedAt: toPriceCheckedDateInput(product.priceCheckedAt),
    fetchWarnings: product.fetchWarnings ?? [],
    promoCode: product.promoCode ?? '',
    customDiscountBadge: product.customDiscountBadge ?? '',
    videoUrl: product.videoUrl ?? '',
  };
}

function toPayload(draft: Draft, reviewStatus: ReviewStatus): Record<string, unknown> {
  return {
    name: draft.name.trim(),
    slug: draft.slug.trim(),
    brand: draft.brand?.trim() ?? '',
    category: draft.category,
    shortDescription: draft.shortDescription.trim(),
    description: draft.description.trim(),
    images: draft.images.map((line) => line.trim()).filter(Boolean),
    specs: draft.specs
      .filter((spec) => spec.label.trim() && spec.value.trim())
      .map((spec) => ({ label: spec.label.trim(), value: spec.value.trim(), highlight: spec.highlight })),
    offers: draft.offers
      .filter((offer) => offer.storeName.trim() && offer.url.trim())
      .map((offer) => ({
        storeName: offer.storeName.trim(),
        network: offer.network,
        advertiserId: offer.advertiserId.trim() || undefined,
        price: parseDecimal(offer.price) ?? 0,
        originalPrice: offer.originalPrice.trim() ? parseDecimal(offer.originalPrice) ?? undefined : undefined,
        url: offer.url.trim(),
        inStock: offer.inStock,
        badge: offer.badge || undefined,
        dealTag: offer.dealTag.trim() || undefined,
        tags: offer.tags.length > 0 ? offer.tags : [offerTagFromOffer(offer)],
      })),
    rating: parseDecimal(draft.rating) ?? 0,
    reviewCount: Math.max(0, Math.round(parseDecimal(draft.reviewCount) ?? 0)),
    featured: draft.featured,
    bestseller: draft.bestseller,
    visible: draft.visible,
    reviewStatus,
    sourceUrl: draft.sourceUrl.trim() || undefined,
    lastFetchedAt: draft.lastFetchedAt || undefined,
    fetchWarnings: draft.fetchWarnings,
    promoCode: draft.promoCode.trim() || undefined,
    customDiscountBadge: draft.customDiscountBadge.trim() || undefined,
    videoUrl: draft.videoUrl.trim() || undefined,
  };
}

export function ProductForm({
  product,
  onSaved,
  onCancel,
}: {
  product?: Product | null;
  onSaved: (product: Product) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(product));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [videoInfo, setVideoInfo] = useState<string | null>(null);
  const [priceDateTouched, setPriceDateTouched] = useState(false);

  const firstImage = useMemo(
    () => draft.images.map((line) => line.trim()).filter(Boolean)[0] ?? '',
    [draft.images]
  );

  const parsedVideo = useMemo(() => parseVideoUrl(draft.videoUrl), [draft.videoUrl]);

  const setImage = (index: number, value: string) =>
    setDraft((current) => ({
      ...current,
      images: current.images.map((image, i) => (i === index ? value : image)),
    }));

  const addImage = () =>
    setDraft((current) =>
      current.images.length >= 8 ? current : { ...current, images: [...current.images, ''] }
    );

  const removeImage = (index: number) =>
    setDraft((current) => {
      const next = current.images.filter((_, i) => i !== index);
      return { ...current, images: next.length > 0 ? next : [''] };
    });

  const moveImage = (index: number, direction: -1 | 1) =>
    setDraft((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.images.length) return current;
      const next = [...current.images];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, images: next };
    });

  const makePrimary = (index: number) =>
    setDraft((current) => {
      if (index === 0) return current;
      const next = [...current.images];
      const [picked] = next.splice(index, 1);
      return { ...current, images: [picked, ...next] };
    });

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const updateSpec = (index: number, patch: Partial<SpecDraft>) =>
    setDraft((current) => ({
      ...current,
      specs: current.specs.map((spec, i) => (i === index ? { ...spec, ...patch } : spec)),
    }));

  const updateOffer = (index: number, patch: Partial<OfferDraft>) =>
    setDraft((current) => ({
      ...current,
      offers: current.offers.map((offer, i) => (i === index ? { ...offer, ...patch } : offer)),
    }));

  const applyMerchantPreset = (index: number, key: string) => {
    const preset = MERCHANT_PRESETS[key];
    if (preset) updateOffer(index, preset);
  };

  const hasExistingValues = useMemo(
    () =>
      Boolean(
        draft.name.trim() ||
          draft.slug.trim() ||
          (draft.brand ?? '').trim() ||
          draft.shortDescription.trim() ||
          draft.description.trim() ||
          draft.images.some((image) => image.trim()) ||
          draft.offers.some((offer) => offer.url.trim() || offer.price.trim())
      ),
    [draft]
  );

  /**
   * Resets every auto-fillable field from this scrape. Empty scrape results
   * clear previous values; nothing is merged back from the prior draft.
   * Only `featured` / `bestseller` / `visible` are preserved because no scraper
   * sets them, and scrape-not-set promo/tag fields are cleared.
   */
  const applyScraped = (result: ScrapeResult) => {
    setVideoInfo(
      result.sourceVideoUrl
        ? 'Seller video detected on AliExpress. Not re-hosted (seller copyright). Upload your own review video to YouTube and paste it in the field above.'
        : null
    );

    // Reset every auto-fillable field from this scrape; do not merge with a
    // previous product. Empty scrape results clear prior values.
    const offers: OfferDraft[] = [{
      ...EMPTY_OFFER,
      storeName: result.offer.storeName,
      network: result.offer.network,
      advertiserId: result.offer.advertiserId ?? '',
      price: result.price !== null ? formatDecimalForInput(result.price) : '',
      originalPrice: result.originalPrice !== null ? formatDecimalForInput(result.originalPrice) : '',
      url: result.offer.url,
      inStock: true,
      badge: '',
      dealTag: '',
      tags: result.offer.tags ?? [offerTagFromOffer(result.offer)].filter(Boolean),
    }];

    const images = result.images.length > 0 ? result.images.slice(0, 8) : [''];
    const specs = result.specs.length > 0
      ? result.specs.slice(0, 16).map((spec, index) => ({
          label: spec.label,
          value: spec.value,
          highlight: index < 3,
        }))
      : [];

    setDraft((current) => ({
      ...current,
      name: result.title ?? current.name,
      slug: result.title ? slugify(result.title) : current.slug,
      brand: result.brand ?? current.brand ?? '',
      category: result.category ?? current.category ?? 'power-charging',
      rating: result.rating !== null ? formatDecimalForInput(result.rating) : '',
      reviewCount: result.reviewCount !== null ? formatDecimalForInput(result.reviewCount) : '',
      shortDescription: result.shortDescription ?? '',
      description: result.description ?? '',
      images,
      specs,
      offers,
      sourceUrl: result.sourceUrl ?? '',
      lastFetchedAt: result.lastFetchedAt ?? '',
      fetchWarnings: result.fetchWarnings ?? result.warnings,
      // Seller video is reference-only. Never auto-fill this field.
      videoUrl: '',
      promoCode: '',
      customDiscountBadge: '',
    }));
  };

  const save = async (reviewStatus: ReviewStatus) => {
    setError(null);

    const payload = toPayload(draft, reviewStatus);
    if (!payload.slug) payload.slug = slugify(draft.name);

    payload.priceCheckedAt = resolvePriceCheckedAt({
      isNew: !product,
      original: product,
      nextOffers: payload.offers as Array<{ price: number; originalPrice?: number }>,
      manualDate: draft.priceCheckedAt,
      manualDateTouched: priceDateTouched,
    });

    setBusy(true);
    const result = product
      ? await adminFetch<{ product: Product }>(`/api/admin/products/${encodeURIComponent(product.id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
      : await adminFetch<{ product: Product }>('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });

    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data.product);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    await save(product ? draft.reviewStatus : 'published');
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      {!product && <QuickImport onApply={applyScraped} dirty={hasExistingValues} />}

      {error && <Banner tone="error" onDismiss={() => setError(null)}>{error}</Banner>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Product title" className="sm:col-span-2">
          <TextInput
            value={draft.name}
            onChange={(event) => {
              const name = event.target.value;
              setDraft((current) => ({
                ...current,
                name,
                // Keep the slug in sync until it has been customised.
                slug:
                  !current.slug || current.slug === slugify(current.name) ? slugify(name) : current.slug,
              }));
            }}
            placeholder="UGREEN Nexode Pro 160W 4-Port GaN Charger"
            required
          />
        </Field>

        <Field label="URL slug" hint="lowercase-with-hyphens">
          <div className="flex gap-2">
            <TextInput
              value={draft.slug}
              onChange={(event) => set('slug', slugify(event.target.value))}
              placeholder="ugreen-nexode-pro-160w"
              required
            />
            <Button type="button" variant="secondary" onClick={() => set('slug', slugify(draft.name))}>
              <Sparkles className="h-3.5 w-3.5" />
            </Button>
          </div>
        </Field>

        <Field label="Brand">
          <TextInput
            value={draft.brand}
            onChange={(event) => set('brand', event.target.value)}
            placeholder="e.g. Anker"
          />
        </Field>

        <Field label="Category">
          <Select
            value={draft.category}
            onChange={(event) => set('category', event.target.value as ProductCategory)}
          >
            <option value="power-charging">Power & Charging</option>
            <option value="desk-setup">Desk Setup</option>
            <option value="audio-edc">Audio & EDC</option>
            <option value="travel-car">Travel & Car</option>
          </Select>
        </Field>

        <Field label="Rating" hint="0 – 5">
          <TextInput
            type="number"
            step="0.1"
            min="0"
            max="5"
            value={draft.rating}
            onChange={(event) => set('rating', event.target.value)}
          />
        </Field>

        <Field label="Review count">
          <TextInput
            type="number"
            min="0"
            step="1"
            value={draft.reviewCount}
            onChange={(event) => set('reviewCount', event.target.value)}
          />
        </Field>

        <Field
          label="Price last checked"
          hint="optional manual override — auto-updates when an offer price changes"
          className="sm:col-span-2"
        >
          <TextInput
            type="date"
            value={draft.priceCheckedAt}
            onChange={(event) => {
              set('priceCheckedAt', event.target.value);
              setPriceDateTouched(true);
            }}
          />
        </Field>

        <Field label="Short description" hint="Card subtitle" className="sm:col-span-2">
          <TextArea
            value={draft.shortDescription}
            onChange={(event) => set('shortDescription', event.target.value)}
            rows={2}
            required
          />
        </Field>

        <Field
          label="Full description"
          hint="optional — shown on the product page"
          className="sm:col-span-2"
        >
          <TextArea
            value={draft.description}
            onChange={(event) => set('description', event.target.value)}
            rows={4}
            placeholder="Long-form overview. Leave blank to omit it from the product page."
          />
        </Field>
      </div>

      {/* Gallery manager */}
      <Panel className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-sky-400" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
              Image gallery
            </h3>
            <span className="text-[11px] text-slate-500">
              {draft.images.length}/8 · first image is primary
            </span>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={addImage}
            disabled={draft.images.length >= 8}
          >
            <Plus className="h-3.5 w-3.5" /> Add Image
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_220px]">
          <div className="space-y-2">
            {draft.images.map((image, index) => {
              const trimmed = image.trim();
              return (
                <div
                  key={index}
                  className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/50 p-2"
                >
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
                    {trimmed ? (
                      <SafeImage
                        src={trimmed}
                        alt={`Image ${index + 1} preview`}
                        fill
                        sizes="56px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-slate-600">
                        <ImageIcon className="h-4 w-4" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Image {index + 1}
                      </span>
                      {index === 0 ? (
                        <span className="rounded border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-300">
                          Primary
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => makePrimary(index)}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-400 hover:border-amber-400/40 hover:text-amber-300"
                        >
                          <Star className="h-2.5 w-2.5" /> Make primary
                        </button>
                      )}
                    </div>
                    <TextInput
                      value={image}
                      onChange={(event) => setImage(index, event.target.value)}
                      placeholder="https://images.unsplash.com/photo-…"
                      className="py-1.5 text-xs"
                      aria-label={`Image ${index + 1} URL`}
                    />
                  </div>

                  <div className="flex shrink-0 flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => moveImage(index, -1)}
                      disabled={index === 0}
                      aria-label={`Move image ${index + 1} up`}
                      className="rounded border border-slate-700 p-1 text-slate-500 hover:border-sky-400/40 hover:text-sky-300 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveImage(index, 1)}
                      disabled={index === draft.images.length - 1}
                      aria-label={`Move image ${index + 1} down`}
                      className="rounded border border-slate-700 p-1 text-slate-500 hover:border-sky-400/40 hover:text-sky-300 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeImage(index)}
                    aria-label={`Remove image ${index + 1}`}
                    className="shrink-0 rounded-lg border border-slate-700 p-2 text-slate-500 hover:border-rose-500/40 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="space-y-2">
            <div className="relative h-40 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
              {firstImage ? (
                <SafeImage
                  src={firstImage}
                  alt="Primary image preview"
                  fill
                  sizes="220px"
                  className="object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center px-3 text-center text-[11px] text-slate-500">
                  Primary image preview
                </div>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Unsplash, AliExpress and Shopify CDNs are optimised automatically. Any other https host
              renders as a plain lazy-loaded image.
            </p>
          </div>
        </div>
      </Panel>

      {/* Discounts & promo */}
      <Panel className="p-4">
        <div className="mb-3 flex items-center gap-2">
          <Ticket className="h-4 w-4 text-amber-300" />
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
            Discounts &amp; promo
          </h3>
          <span className="text-[11px] text-slate-500">both are optional</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Coupon / Promo Code" hint="shown on card + detail">
            <TextInput
              value={draft.promoCode}
              onChange={(event) =>
                set('promoCode', event.target.value.toUpperCase().replace(/[^A-Z0-9._-]/g, ''))
              }
              placeholder="e.g. SAVE10"
              maxLength={40}
              className="font-mono uppercase tracking-wide"
            />
          </Field>
          <Field label="Custom Discount Callout" hint={`${draft.customDiscountBadge.length}/90`}>
            <TextInput
              value={draft.customDiscountBadge}
              onChange={(event) => set('customDiscountBadge', event.target.value)}
              placeholder="Flash Sale: Extra 20% Off"
              maxLength={90}
            />
          </Field>
        </div>

        {(draft.promoCode || draft.customDiscountBadge) && (
          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Public preview
            </p>
            {draft.customDiscountBadge && (
              <p className="mb-2 text-[11px] font-semibold text-amber-200">
                🔥 {draft.customDiscountBadge}
              </p>
            )}
            {draft.promoCode && (
              <CouponBadge code={draft.promoCode} callout={draft.customDiscountBadge} />
            )}
          </div>
        )}
      </Panel>

      {/* Showcase video */}
      <Panel className="p-4">
        <div className="mb-3 flex items-center gap-2">
          <Film className="h-4 w-4 text-purple-400" />
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
            Showcase video
          </h3>
          <span className="text-[11px] text-slate-500">optional</span>
        </div>

        <Field label="Product Showcase / Review Video URL">
          <TextInput
            value={draft.videoUrl}
            onChange={(event) => set('videoUrl', event.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            spellCheck={false}
          />
        </Field>
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{VIDEO_HINT}</p>
        {videoInfo && <p className="mt-1.5 text-[11px] leading-relaxed text-amber-300">{videoInfo}</p>}

        {draft.videoUrl.trim() &&
          (parsedVideo ? (
            <div className="mt-3 max-w-xl">
              <VideoEmbed url={draft.videoUrl} title={draft.name || 'Product'} poster={firstImage} />
              <p className="mt-1.5 text-[11px] text-emerald-400">
                Recognised as {parsedVideo.kind.toUpperCase()} — this is what visitors will see.
              </p>
            </div>
          ) : (
            <div className="mt-3">
              <Banner tone="error">Unsupported video URL. {VIDEO_HINT}</Banner>
            </div>
          ))}
      </Panel>

      {/* Specs */}
      <Panel className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
            Specifications
          </h3>
          <Button
            type="button"
            variant="secondary"
            onClick={() => set('specs', [...draft.specs, { label: '', value: '', highlight: false }])}
          >
            <Plus className="h-3.5 w-3.5" /> Add spec
          </Button>
        </div>
        <div className="space-y-2">
          {draft.specs.map((spec, index) => (
            <div key={index} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
              <TextInput
                value={spec.label}
                onChange={(event) => updateSpec(index, { label: event.target.value })}
                placeholder="Max Output"
              />
              <TextInput
                value={spec.value}
                onChange={(event) => updateSpec(index, { value: event.target.value })}
                placeholder="160W Total"
              />
              <button
                type="button"
                onClick={() => updateSpec(index, { highlight: !spec.highlight })}
                aria-pressed={spec.highlight}
                title="Highlight on product card"
                className={`inline-flex items-center justify-center rounded-xl border px-3 text-[11px] font-bold transition ${
                  spec.highlight
                    ? 'border-sky-400/40 bg-sky-500/15 text-sky-300'
                    : 'border-slate-700 bg-slate-950 text-slate-500'
                }`}
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => set('specs', draft.specs.filter((_, i) => i !== index))}
                aria-label="Remove spec"
                className="inline-flex items-center justify-center rounded-xl border border-slate-700 px-3 text-slate-500 hover:border-rose-500/40 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </Panel>

      {/* Offers */}
      <Panel className="p-4">
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
            Store offers &amp; affiliate links
          </h3>
          <Button
            type="button"
            variant="secondary"
            onClick={() => set('offers', [...draft.offers, { ...EMPTY_OFFER }])}
          >
            <Plus className="h-3.5 w-3.5" /> Add offer
          </Button>
        </div>
        <p className="mb-3 text-[11px] text-slate-500">
          Sale price, regular price and discount % all derive from these offers — the cheapest offer is the
          headline price shown on the site.
        </p>

        <div className="space-y-4">
          {draft.offers.map((offer, index) => {
            const discount = computeOfferDiscount(offer.price, offer.originalPrice);
            const sale = parseDecimal(offer.price);
            const regular = parseDecimal(offer.originalPrice);
            const bothFilled = offer.price.trim() !== '' && offer.originalPrice.trim() !== '';
            const invalidPrice =
              bothFilled &&
              sale !== null &&
              regular !== null &&
              sale > 0 &&
              regular > 0 &&
              regular <= sale;

            return (
            <div key={index} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Offer {index + 1}
                  </span>
                  {discount && (
                    <span className="rounded border border-emerald-400/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                      Save {discount.percent}%
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {(offer.tags ?? []).map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-300"
                    >
                      {tag}
                    </span>
                  ))}
                  <button
                    type="button"
                    onClick={() => set('offers', draft.offers.filter((_, i) => i !== index))}
                    aria-label="Remove offer"
                    className="rounded-md border border-slate-700 p-1.5 text-slate-500 hover:border-rose-500/40 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="mb-2 flex items-center gap-1">
                <span className="text-[10px] font-semibold text-slate-500">Quick preset:</span>
                {Object.entries(MERCHANT_PRESETS).map(([key]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyMerchantPreset(index, key)}
                    disabled={offer.url.trim() !== '' || offer.price.trim() !== ''}
                    className={`rounded-md border border-slate-700 px-2 py-0.5 text-[10px] font-semibold transition ${
                      offer.url.trim() !== '' || offer.price.trim() !== ''
                        ? 'text-slate-600 border-slate-700/50 cursor-not-allowed'
                        : 'text-slate-400 hover:border-sky-400/40 hover:text-sky-300'
                    }`}
                  >
                    {key}
                  </button>
                ))}
              </div>
              <p className="mb-2 text-[10px] text-slate-500">
                These buttons change the store and network only. They do not change the link. Use them only on an empty manual offer.
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <TextInput
                  value={offer.storeName}
                  onChange={(event) => updateOffer(index, { storeName: event.target.value })}
                  placeholder="Store name"
                />
                <Select
                  value={offer.network}
                  onChange={(event) =>
                    updateOffer(index, { network: event.target.value as StoreOffer['network'] })
                  }
                >
                  <option value="awin">Awin</option>
                  <option value="aliexpress">AliExpress</option>
                  <option value="direct">Direct</option>
                </Select>
                <TextInput
                  value={offer.advertiserId}
                  onChange={(event) =>
                    updateOffer(index, { advertiserId: event.target.value.replace(/[^\d]/g, '') })
                  }
                  inputMode="numeric"
                  placeholder="Merchant ID (e.g. 6378)"
                />
                <div className="lg:col-span-2">
                  <TextInput
                    value={offer.dealTag}
                    onChange={(event) => updateOffer(index, { dealTag: event.target.value })}
                    placeholder="Deal badge / tag (e.g. ⚡ Flash Deal)"
                    maxLength={48}
                    aria-label={`Offer ${index + 1} deal badge or tag`}
                  />
                  <div className="mt-1 flex flex-wrap gap-1">
                    {DEAL_TAG_PRESETS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          updateOffer(index, {
                            dealTag: offer.dealTag === tag ? '' : tag,
                          })
                        }
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                          offer.dealTag === tag
                            ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                            : 'border-slate-700 text-slate-400 hover:border-amber-400/40 hover:text-amber-200'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
                <TextInput
                  type="text"
                  inputMode="decimal"
                  value={offer.price}
                  onChange={(event) =>
                    updateOffer(index, { price: normaliseDecimalInput(event.target.value) })
                  }
                  placeholder="Sale price (USD)"
                  aria-label={`Offer ${index + 1} sale price`}
                />
                <TextInput
                  type="text"
                  inputMode="decimal"
                  value={offer.originalPrice}
                  onChange={(event) =>
                    updateOffer(index, { originalPrice: normaliseDecimalInput(event.target.value) })
                  }
                  placeholder="Regular price (USD)"
                  aria-label={`Offer ${index + 1} regular price`}
                />
                <TextInput
                  value={offer.url}
                  onChange={(event) => updateOffer(index, { url: event.target.value })}
                  placeholder="https://… destination URL"
                  className="lg:col-span-2"
                />
              </div>

              {discount && (
                <p className="mt-2 inline-flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-bold text-emerald-300">
                  Save {discount.percent}% ({discount.amount} OFF)
                </p>
              )}
              {invalidPrice && (
                <p className="mt-2 text-[11px] font-semibold text-rose-300">
                  Regular price should be above the sale price.
                </p>
              )}

              <label className="mt-2 inline-flex items-center gap-2 text-[11px] text-slate-400">
                <input
                  type="checkbox"
                  checked={offer.inStock}
                  onChange={(event) => updateOffer(index, { inStock: event.target.checked })}
                  className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900"
                />
                In stock
              </label>
            </div>
            );
          })}
        </div>
      </Panel>

      {/* Flags */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Toggle
          checked={draft.featured}
          onChange={(value) => set('featured', value)}
          label="Featured deal"
          description="Shows in homepage hero grid"
        />
        <Toggle
          checked={draft.bestseller}
          onChange={(value) => set('bestseller', value)}
          label="Bestseller"
          description="Adds the ⚡ bestseller badge"
        />
        <Toggle
          checked={draft.visible}
          onChange={(value) => set('visible', value)}
          label="Visible on site"
          description="Off hides it without deleting"
        />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-4">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => void save('needs_review')}>
          Save as draft
        </Button>
        <Button type="submit" variant="primary" loading={busy}>
          {product ? 'Save changes' : 'Create product'}
        </Button>
      </div>
    </form>
  );
}
