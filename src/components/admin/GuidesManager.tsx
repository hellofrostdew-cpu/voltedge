'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExternalLink, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { Guide } from '@/types/guide';
import { SafeImage } from '@/components/ui/SafeImage';
import {
  Banner,
  Button,
  ConfirmDialog,
  Field,
  Modal,
  PageHeader,
  Panel,
  Select,
  TextArea,
  TextInput,
  adminFetch,
  formatDate,
} from './ui';

interface ProductOption {
  slug: string;
  name: string;
}

interface GuideDraft {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
  updatedAt: string;
  author: string;
  authorRole: string;
  category: string;
  coverImage: string;
  readingTime: string;
  featuredProducts: string[];
  content: string;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function toDraft(guide?: Guide | null): GuideDraft {
  if (!guide) {
    return {
      slug: '',
      title: '',
      excerpt: '',
      publishedAt: today(),
      updatedAt: today(),
      author: 'VoltEdge Editorial',
      authorRole: 'Hardware Test Engineer',
      category: 'power-charging',
      coverImage: '',
      readingTime: '6 min read',
      featuredProducts: [],
      content: '## Section heading\n\nWrite the guide here using Markdown.\n',
    };
  }

  return {
    slug: guide.slug,
    title: guide.frontmatter.title,
    excerpt: guide.frontmatter.excerpt,
    publishedAt: guide.frontmatter.publishedAt,
    updatedAt: guide.frontmatter.updatedAt,
    author: guide.frontmatter.author,
    authorRole: guide.frontmatter.authorRole,
    category: guide.frontmatter.category,
    coverImage: guide.frontmatter.coverImage,
    readingTime: guide.frontmatter.readingTime,
    featuredProducts: guide.frontmatter.featuredProducts ?? [],
    content: guide.content,
  };
}

function estimateReadingTime(markdown: string): string {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 220))} min read`;
}

function GuideForm({
  guide,
  products,
  onSaved,
  onCancel,
}: {
  guide?: Guide | null;
  products: ProductOption[];
  onSaved: (slug: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<GuideDraft>(() => toDraft(guide));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof GuideDraft>(key: K, value: GuideDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const toggleProduct = (slug: string) =>
    setDraft((current) => ({
      ...current,
      featuredProducts: current.featuredProducts.includes(slug)
        ? current.featuredProducts.filter((item) => item !== slug)
        : [...current.featuredProducts, slug],
    }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const payload = { guide: draft };
    const result = guide
      ? await adminFetch<{ slug: string }>(`/api/admin/guides/${encodeURIComponent(guide.slug)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
      : await adminFetch<{ slug: string }>('/api/admin/guides', {
          method: 'POST',
          body: JSON.stringify(payload),
        });

    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data.slug);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && <Banner tone="error" onDismiss={() => setError(null)}>{error}</Banner>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2">
          <TextInput value={draft.title} onChange={(event) => set('title', event.target.value)} required />
        </Field>
        <Field label="Slug" hint="lowercase-with-hyphens">
          <TextInput value={draft.slug} onChange={(event) => set('slug', event.target.value)} required />
        </Field>
        <Field label="Category">
          <Select value={draft.category} onChange={(event) => set('category', event.target.value)}>
            <option value="power-charging">GaN Power &amp; MagSafe Charging</option>
            <option value="desk-setup">Ergonomic Desk &amp; Workspace</option>
            <option value="audio-edc">Hi-Res Audio &amp; Daily Carry</option>
            <option value="travel-car">Travel Tech &amp; MagSafe Car Mounts</option>
          </Select>
        </Field>
        <Field label="Excerpt" className="sm:col-span-2">
          <TextArea value={draft.excerpt} onChange={(event) => set('excerpt', event.target.value)} rows={2} required />
        </Field>
        <Field label="Author">
          <TextInput value={draft.author} onChange={(event) => set('author', event.target.value)} required />
        </Field>
        <Field label="Author role">
          <TextInput value={draft.authorRole} onChange={(event) => set('authorRole', event.target.value)} required />
        </Field>
        <Field label="Published">
          <TextInput type="date" value={draft.publishedAt} onChange={(event) => set('publishedAt', event.target.value)} required />
        </Field>
        <Field label="Updated">
          <TextInput type="date" value={draft.updatedAt} onChange={(event) => set('updatedAt', event.target.value)} required />
        </Field>
        <Field label="Reading time" hint="auto-calculated on save if blank">
          <div className="flex gap-2">
            <TextInput value={draft.readingTime} onChange={(event) => set('readingTime', event.target.value)} />
            <Button type="button" variant="secondary" onClick={() => set('readingTime', estimateReadingTime(draft.content))}>
              Auto
            </Button>
          </div>
        </Field>
        <Field label="Cover image URL">
          <TextInput
            value={draft.coverImage}
            onChange={(event) => set('coverImage', event.target.value)}
            placeholder="https://…"
            required
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_200px]">
        <Field label="Content (Markdown)">
          <TextArea
            value={draft.content}
            onChange={(event) => set('content', event.target.value)}
            rows={16}
            className="font-mono text-xs"
            required
          />
        </Field>
        <div className="space-y-3">
          <div className="relative h-28 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            {draft.coverImage ? (
              <SafeImage src={draft.coverImage} alt="Cover preview" fill sizes="200px" className="object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-[11px] text-slate-500">Cover preview</div>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
              Featured products
            </p>
            <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/60 p-2">
              {products.map((product) => (
                <label key={product.slug} className="flex items-start gap-2 rounded-lg px-1.5 py-1 text-[11px] text-slate-300 hover:bg-slate-900">
                  <input
                    type="checkbox"
                    checked={draft.featuredProducts.includes(product.slug)}
                    onChange={() => toggleProduct(product.slug)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-600 bg-slate-900"
                  />
                  <span className="leading-snug">{product.name}</span>
                </label>
              ))}
              {products.length === 0 && <p className="px-2 py-2 text-[11px] text-slate-500">No products yet.</p>}
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-slate-800 pt-4">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={busy}>
          {guide ? 'Save guide' : 'Create guide'}
        </Button>
      </div>
    </form>
  );
}

export function GuidesManager({
  initialGuides,
  products,
  initialSlug,
}: {
  initialGuides: Guide[];
  products: ProductOption[];
  initialSlug?: string;
}) {
  const router = useRouter();
  const [guides, setGuides] = useState<Guide[]>(initialGuides);
  const [editing, setEditing] = useState<Guide | 'new' | null>(() => {
    if (!initialSlug) return null;
    return initialGuides.find((guide) => guide.slug === initialSlug) ?? null;
  });
  const [deleting, setDeleting] = useState<Guide | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSaved = async (slug: string) => {
    setEditing(null);
    setNotice(`Guide saved. Live at /guides/${slug}`);
    const result = await adminFetch<{ guides: Guide[] }>('/api/admin/guides');
    if (result.ok) setGuides(result.data.guides);
    router.refresh();
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    setError(null);
    const result = await adminFetch<{ ok: true }>(`/api/admin/guides/${encodeURIComponent(deleting.slug)}`, {
      method: 'DELETE',
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setGuides((current) => current.filter((guide) => guide.slug !== deleting.slug));
    setNotice('Guide deleted.');
    setDeleting(null);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Guides"
        description="Markdown articles stored in Supabase. Changes are live immediately."
        actions={
          <Button variant="primary" onClick={() => setEditing('new')}>
            <Plus className="h-3.5 w-3.5" /> New guide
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

      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-bold">Guide</th>
                <th className="px-4 py-3 font-bold">Author</th>
                <th className="px-4 py-3 font-bold">Reads</th>
                <th className="px-4 py-3 font-bold">Updated</th>
                <th className="px-4 py-3 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {guides.map((guide) => (
                <tr key={guide.slug} className="hover:bg-slate-800/30">
                  <td className="px-4 py-3">
                    <p className="line-clamp-1 font-bold text-slate-100">{guide.frontmatter.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      /{guide.slug} · {guide.frontmatter.readingTime}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-400">{guide.frontmatter.author}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <Eye className="h-3 w-3 text-emerald-400" /> {guide.views ?? 0}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[11px] text-slate-500">{formatDate(guide.frontmatter.updatedAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        href={`/guides/${guide.slug}`}
                        target="_blank"
                        aria-label={`View ${guide.frontmatter.title}`}
                        className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:border-sky-400/50 hover:text-sky-300"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setEditing(guide)}
                        className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:border-sky-400/50 hover:text-white"
                        aria-label={`Edit ${guide.frontmatter.title}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(guide)}
                        className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:border-rose-500/50 hover:text-rose-300"
                        aria-label={`Delete ${guide.frontmatter.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {guides.length === 0 && <p className="px-4 py-12 text-center text-xs text-slate-500">No guides yet.</p>}
        <div className="border-t border-slate-800 px-4 py-2.5 text-[11px] text-slate-500">{guides.length} guides</div>
      </Panel>

      <Modal
        open={editing !== null}
        title={editing && editing !== 'new' ? 'Edit guide' : 'New guide'}
        onClose={() => setEditing(null)}
        wide
      >
        <GuideForm
          guide={editing && editing !== 'new' ? editing : null}
          products={products}
          onSaved={handleSaved}
          onCancel={() => setEditing(null)}
        />
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete guide"
        message={
          <>
            Are you sure you want to delete{' '}
            <strong className="text-white">{deleting?.frontmatter.title}</strong>?
            <br />
            This permanently deletes the guide from the database.{' '}
            <strong className="text-white">This action cannot be undone — no backup is kept.</strong>
          </>
        }
        confirmLabel="Delete guide"
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
