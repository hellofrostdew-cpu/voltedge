'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  LayoutTemplate,
  Megaphone,
  Save,
  ShieldCheck,
  Tags,
  Film,
  ImageIcon,
  Wand2,
} from 'lucide-react';
import { SiteConfig, HeroStatTone, HeroMediaType } from '@/types/site-config';
import { CategoryInfo } from '@/types/product';
import { HeroMedia } from '@/components/ui/HeroMedia';
import {
  Banner,
  Button,
  Field,
  PageHeader,
  Panel,
  Select,
  TextArea,
  TextInput,
  Toggle,
  adminFetch,
} from './ui';

const TONES: HeroStatTone[] = ['sky', 'violet', 'emerald'];

export function ContentEditor({ initialConfig }: { initialConfig: SiteConfig }) {
  const router = useRouter();
  const [config, setConfig] = useState<SiteConfig>(initialConfig);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mediaType = config.hero.mediaType ?? 'video';

  const patch = (updater: (current: SiteConfig) => SiteConfig) =>
    setConfig((current) => updater(current));

  const setAnnouncement = <K extends keyof SiteConfig['announcement']>(
    key: K,
    value: SiteConfig['announcement'][K]
  ) => patch((current) => ({ ...current, announcement: { ...current.announcement, [key]: value } }));

  const setHero = <K extends keyof SiteConfig['hero']>(key: K, value: SiteConfig['hero'][K]) =>
    patch((current) => ({ ...current, hero: { ...current.hero, [key]: value } }));

  const setStat = (index: number, patchStat: Partial<SiteConfig['hero']['stats'][number]>) =>
    patch((current) => ({
      ...current,
      hero: {
        ...current.hero,
        stats: current.hero.stats.map((stat, i) => (i === index ? { ...stat, ...patchStat } : stat)),
      },
    }));

  const setCategory = (id: string, patchCat: Partial<CategoryInfo>) =>
    patch((current) => ({
      ...current,
      categories: current.categories.map((cat) => (cat.id === id ? { ...cat, ...patchCat } : cat)),
    }));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    setError(null);

    const result = await adminFetch<{ config: SiteConfig }>('/api/admin/site-config', {
      method: 'PUT',
      body: JSON.stringify(config),
    });
    setBusy(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }
    setConfig(result.data.config);
    setNotice('Site content saved and live.');
    router.refresh();
  };

  return (
    <form onSubmit={save} className="space-y-6">
      <PageHeader
        title="Site content"
        description="Edit the announcement bar, homepage hero and category copy. Changes appear immediately."
        actions={
          <Button type="submit" variant="primary" loading={busy}>
            <Save className="h-3.5 w-3.5" /> Save changes
          </Button>
        }
      />

      {notice && (
        <Banner tone="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Banner>
      )}
      {error && (
        <Banner tone="error" onDismiss={() => setError(null)}>
          {error}
        </Banner>
      )}

      {/* Announcement bar */}
      <Panel className="p-5">
        <h2 className="mb-4 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-200">
          <Megaphone className="h-4 w-4 text-sky-400" /> Top announcement bar
        </h2>

        <div className="mb-4">
          <Toggle
            checked={config.announcement.visible}
            onChange={(value) => setAnnouncement('visible', value)}
            label="Show announcement bar"
            description="Turn off to hide it across the whole site"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Primary text" hint="Bold, with ⚡ icon">
            <TextInput
              value={config.announcement.primaryText}
              onChange={(event) => setAnnouncement('primaryText', event.target.value)}
            />
          </Field>
          <Field label="Secondary text">
            <TextInput
              value={config.announcement.secondaryText}
              onChange={(event) => setAnnouncement('secondaryText', event.target.value)}
            />
          </Field>
          <Field label="Compliance text" hint="Green, right side">
            <TextInput
              value={config.announcement.complianceText}
              onChange={(event) => setAnnouncement('complianceText', event.target.value)}
            />
          </Field>
          <Field label="Link label">
            <TextInput
              value={config.announcement.linkLabel}
              onChange={(event) => setAnnouncement('linkLabel', event.target.value)}
            />
          </Field>
          <Field label="Link URL" className="sm:col-span-2">
            <TextInput
              value={config.announcement.linkHref}
              onChange={(event) => setAnnouncement('linkHref', event.target.value)}
            />
          </Field>
        </div>

        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-2 text-[11px] text-slate-400">
          <span className="font-semibold text-sky-400">⚡ {config.announcement.primaryText}</span>
          {config.announcement.secondaryText && (
            <span className="ml-2 text-slate-500">• {config.announcement.secondaryText}</span>
          )}
        </div>
      </Panel>

      {/* Hero */}
      <Panel className="p-5">
        <h2 className="mb-4 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-200">
          <LayoutTemplate className="h-4 w-4 text-purple-400" /> Homepage hero
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Badge text" className="sm:col-span-2">
            <TextInput value={config.hero.badge} onChange={(event) => setHero('badge', event.target.value)} />
          </Field>
          <Field label="Headline — first part">
            <TextInput
              value={config.hero.headlinePrefix}
              onChange={(event) => setHero('headlinePrefix', event.target.value)}
            />
          </Field>
          <Field label="Headline — gradient part">
            <TextInput
              value={config.hero.headlineHighlight}
              onChange={(event) => setHero('headlineHighlight', event.target.value)}
            />
          </Field>
          <Field label="Subheadline" className="sm:col-span-2">
            <TextArea
              value={config.hero.subheadline}
              onChange={(event) => setHero('subheadline', event.target.value)}
              rows={3}
            />
          </Field>
        </div>

        {/* Hero visual media */}
        <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
              <Film className="h-4 w-4 text-sky-400" /> Hero visual media
            </h3>
            <span className="text-[11px] text-slate-500">
              Full-bleed background behind the headline and CTAs
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Media type">
              <Select
                value={mediaType}
                onChange={(event) => setHero('mediaType', event.target.value as HeroMediaType)}
              >
                <option value="gradient">Gradient</option>
                <option value="image">Custom Image</option>
                <option value="video">Cinematic Video</option>
              </Select>
            </Field>

            <Field label="Media URL" hint="https:// or /public path">
              <div className="flex flex-wrap gap-2">
                <TextInput
                  value={config.hero.mediaUrl ?? ''}
                  onChange={(event) => setHero('mediaUrl', event.target.value)}
                  placeholder="/videos/hero-banner.mp4"
                  disabled={mediaType === 'gradient'}
                  spellCheck={false}
                  className="min-w-0 flex-1"
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="whitespace-nowrap"
                  disabled={mediaType === 'gradient'}
                  onClick={() => {
                    setHero('mediaType', 'video');
                    setHero('mediaUrl', '/videos/hero-banner.mp4');
                  }}
                >
                  <Wand2 className="h-3.5 w-3.5" /> Use /videos/hero-banner.mp4
                </Button>
              </div>
            </Field>

            <Field label="Poster URL" hint="Shown before the video loads" className="sm:col-span-2">
              <div className="flex flex-wrap gap-2">
                <TextInput
                  value={config.hero.posterUrl ?? ''}
                  onChange={(event) => setHero('posterUrl', event.target.value)}
                  placeholder="/images/hero/hero-banner.jpg"
                  disabled={mediaType === 'gradient'}
                  spellCheck={false}
                  className="min-w-0 flex-1"
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="whitespace-nowrap"
                  disabled={mediaType === 'gradient'}
                  onClick={() => setHero('posterUrl', '/images/hero/hero-banner.jpg')}
                >
                  <ImageIcon className="h-3.5 w-3.5" /> Use hero poster
                </Button>
              </div>
            </Field>
          </div>

          {mediaType !== 'gradient' && !config.hero.mediaUrl?.trim() && (
            <Banner tone="info">
              No media URL yet — the site keeps the gradient background until you add one.
            </Banner>
          )}

          {mediaType === 'video' &&
            config.hero.mediaUrl?.trim() &&
            !/\.(mp4|webm|ogg)(\?.*)?$/i.test(config.hero.mediaUrl.trim()) && (
              <Banner tone="info">
                This URL does not end in .mp4/.webm/.ogg. It will still render if the host serves a
                direct video file.
              </Banner>
            )}

          <div className="relative mt-3 aspect-video overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            {mediaType === 'gradient' || !config.hero.mediaUrl?.trim() ? (
              <div className="flex h-full items-center justify-center bg-glow-radial px-4 text-center text-[11px] text-slate-500">
                {mediaType === 'gradient'
                  ? 'Gradient background — no media file.'
                  : 'Add a media URL to preview it here. The site falls back to the gradient.'}
              </div>
            ) : (
              <HeroMedia
                type={mediaType}
                url={config.hero.mediaUrl}
                poster={config.hero.posterUrl}
                className="h-full w-full object-cover"
              />
            )}
            {mediaType !== 'gradient' && config.hero.mediaUrl?.trim() && (
              <span className="pointer-events-none absolute left-3 top-3 rounded-md bg-slate-950/80 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                {mediaType === 'video' ? 'Video preview' : 'Image preview'}
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-slate-800 bg-glow-radial p-5 text-center">
          <p className="text-[10px] font-bold uppercase tracking-widest text-sky-400">
            {config.hero.badge}
          </p>
          <p className="mt-2 text-xl font-extrabold leading-tight text-white">
            {config.hero.headlinePrefix}{' '}
            <span className="bg-gradient-to-r from-sky-400 via-cyan-300 to-purple-400 bg-clip-text text-transparent">
              {config.hero.headlineHighlight}
            </span>
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Primary button label">
            <TextInput
              value={config.hero.primaryCta.label}
              onChange={(event) =>
                setHero('primaryCta', { ...config.hero.primaryCta, label: event.target.value })
              }
            />
          </Field>
          <Field label="Primary button URL">
            <TextInput
              value={config.hero.primaryCta.href}
              onChange={(event) =>
                setHero('primaryCta', { ...config.hero.primaryCta, href: event.target.value })
              }
            />
          </Field>
          <Field label="Secondary button label">
            <TextInput
              value={config.hero.secondaryCta.label}
              onChange={(event) =>
                setHero('secondaryCta', { ...config.hero.secondaryCta, label: event.target.value })
              }
            />
          </Field>
          <Field label="Secondary button URL">
            <TextInput
              value={config.hero.secondaryCta.href}
              onChange={(event) =>
                setHero('secondaryCta', { ...config.hero.secondaryCta, href: event.target.value })
              }
            />
          </Field>
        </div>

        <h3 className="mt-6 mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          Trust metrics
        </h3>
        <div className="space-y-2">
          {config.hero.stats.map((stat, index) => (
            <div key={index} className="grid grid-cols-1 gap-2 sm:grid-cols-[120px_1fr_150px]">
              <TextInput
                value={stat.value}
                onChange={(event) => setStat(index, { value: event.target.value })}
                placeholder='240W or "auto"'
                aria-label={`Metric ${index + 1} value`}
              />
              <TextInput
                value={stat.label}
                onChange={(event) => setStat(index, { label: event.target.value })}
                placeholder="Label"
                aria-label={`Metric ${index + 1} label`}
              />
              <Select
                value={stat.tone}
                onChange={(event) => setStat(index, { tone: event.target.value as HeroStatTone })}
                aria-label={`Metric ${index + 1} colour`}
              >
                {TONES.map((tone) => (
                  <option key={tone} value={tone}>
                    {tone}
                  </option>
                ))}
              </Select>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Use <code className="text-slate-300">auto</code> as a value to display the live product count.
        </p>
      </Panel>

      {/* Affiliate disclosure */}
      <Panel className="p-5">
        <h2 className="mb-1 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-200">
          <ShieldCheck className="h-4 w-4 text-emerald-400" /> Affiliate disclosure
        </h2>
        <p className="mb-4 text-[11px] text-slate-500">
          Shown once below every product grid and offer comparison table. Leave it empty to hide
          the notice everywhere.
        </p>

        <Field
          label="Disclosure text"
          hint="Empty = hidden"
          className="block"
        >
          <TextArea
            value={config.affiliateDisclosureText}
            onChange={(event) =>
              patch((current) => ({
                ...current,
                affiliateDisclosureText: event.target.value,
              }))
            }
            rows={4}
            placeholder="Prices and availability are subject to change without notice…"
          />
        </Field>

        {config.affiliateDisclosureText.trim() ? (
          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Storefront preview
            </p>
            <p className="mt-1 text-xs text-slate-400">{config.affiliateDisclosureText}</p>
          </div>
        ) : (
          <Banner tone="info">
            The disclosure is currently empty, so it will not appear on the storefront.
          </Banner>
        )}
      </Panel>

      {/* Categories */}
      <Panel className="p-5">
        <h2 className="mb-1 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-200">
          <Tags className="h-4 w-4 text-emerald-400" /> Categories
        </h2>
        <p className="mb-4 text-[11px] text-slate-500">
          Ids are fixed (they are part of URLs and product references). Names, subtitles and badges are editable.
        </p>

        <div className="space-y-4">
          {config.categories.map((cat) => (
            <div key={cat.id} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
              <div className="mb-2 flex items-center justify-between">
                <code className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {cat.id}
                </code>
                <span className="text-[10px] text-slate-600">icon: {cat.iconName}</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <TextInput
                  value={cat.name}
                  onChange={(event) => setCategory(cat.id, { name: event.target.value })}
                  placeholder="Full name"
                  aria-label={`${cat.id} name`}
                />
                <TextInput
                  value={cat.shortName}
                  onChange={(event) => setCategory(cat.id, { shortName: event.target.value })}
                  placeholder="Short name"
                  aria-label={`${cat.id} short name`}
                />
                <TextInput
                  value={cat.badgeText}
                  onChange={(event) => setCategory(cat.id, { badgeText: event.target.value })}
                  placeholder="Badge text"
                  aria-label={`${cat.id} badge`}
                />
                <TextInput
                  value={cat.description}
                  onChange={(event) => setCategory(cat.id, { description: event.target.value })}
                  placeholder="Description"
                  aria-label={`${cat.id} description`}
                />
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={busy}>
          <Save className="h-3.5 w-3.5" /> Save changes
        </Button>
      </div>
    </form>
  );
}
