'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExternalLink, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Product } from '@/types/product';
import { CategoryInfo } from '@/types/product';
import { getLowestPriceOffer } from '@/lib/pricing';
import { formatPrice } from '@/lib/utils';
import { ProductForm } from './ProductForm';
import {
  Banner,
  Button,
  ConfirmDialog,
  Modal,
  PageHeader,
  Panel,
  Select,
  TextInput,
  adminFetch,
  formatDate,
} from './ui';

function reviewStatusOf(product: Product): Product['reviewStatus'] {
  return product.reviewStatus ?? 'published';
}

export function ProductsManager({
  initialProducts,
  categories,
  initialEditId,
  openNew = false,
}: {
  initialProducts: Product[];
  categories: CategoryInfo[];
  initialEditId?: string;
  openNew?: boolean;
}) {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');

  const [editing, setEditing] = useState<Product | 'new' | null>(() => {
    if (openNew) return 'new';
    if (initialEditId) return initialProducts.find((p) => p.id === initialEditId) ?? null;
    return null;
  });
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const term = query.toLowerCase().trim();
    return products.filter((product) => {
      const matchesQuery =
        !term ||
        product.name.toLowerCase().includes(term) ||
        (product.brand ?? '').toLowerCase().includes(term) ||
        product.slug.includes(term);
      const matchesCategory = category === 'all' || product.category === category;
      const matchesStatus =
        status === 'all' ||
        (status === 'visible' && product.visible !== false) ||
        (status === 'hidden' && product.visible === false) ||
        (status === 'featured' && product.featured) ||
        (status === 'published' && reviewStatusOf(product) === 'published') ||
        (status === 'needs_review' && reviewStatusOf(product) === 'needs_review') ||
        (status === 'draft' && reviewStatusOf(product) === 'draft');
      return matchesQuery && matchesCategory && matchesStatus;
    });
  }, [products, query, category, status]);

  const handleSaved = (saved: Product) => {
    setProducts((current) => {
      const exists = current.some((p) => p.id === saved.id);
      return exists ? current.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...current];
    });
    setEditing(null);
    setNotice(`“${saved.name}” saved. Changes are live on the site.`);
    router.refresh();
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    setError(null);
    const result = await adminFetch<{ ok: true }>(
      `/api/admin/products/${encodeURIComponent(deleting.id)}`,
      { method: 'DELETE' }
    );
    setBusy(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }
    setProducts((current) => current.filter((p) => p.id !== deleting.id));
    setNotice(`“${deleting.name}” deleted.`);
    setDeleting(null);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products"
        description="Add, edit, hide or delete any product. Prices come from each store offer."
        actions={
          <Button variant="primary" onClick={() => setEditing('new')}>
            <Plus className="h-3.5 w-3.5" /> New product
          </Button>
        }
      />

      {notice && (
        <Banner tone="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Banner>
      )}
      {error && !deleting && (
        <Banner tone="error" onDismiss={() => setError(null)}>
          {error}
        </Banner>
      )}

      <Panel className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_180px_160px]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <TextInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search products, brands, slugs…"
              className="pl-9"
              aria-label="Search products"
            />
          </div>
          <Select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.shortName}
              </option>
            ))}
          </Select>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="all">All statuses</option>
            <option value="visible">Visible</option>
            <option value="hidden">Hidden</option>
            <option value="featured">Featured</option>
            <option value="published">Published</option>
          <option value="needs_review">Needs review</option>
          <option value="draft">Draft</option>
          </Select>
        </div>
      </Panel>

      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-bold">Product</th>
                <th className="px-4 py-3 font-bold">Category</th>
                <th className="px-4 py-3 font-bold">Best price</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold">Updated</th>
                <th className="px-4 py-3 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((product) => {
                const best = product.offers.length > 0 ? getLowestPriceOffer(product) : null;
                return (
                  <tr key={product.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-100">{product.name}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {product.brand} · /{product.slug}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-400">
                      {categories.find((cat) => cat.id === product.category)?.shortName ?? product.category}
                    </td>
                    <td className="px-4 py-3">
                      {best ? (
                        <>
                          <span className="font-bold text-white">{formatPrice(best.price)}</span>
                          {best.originalPrice && (
                            <span className="ml-1.5 text-[11px] text-slate-500 line-through">
                              {formatPrice(best.originalPrice)}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {product.visible === false ? (
                          <span className="rounded border border-slate-700 bg-slate-800/70 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-400">
                            Hidden
                          </span>
                        ) : (
                          <span className="rounded border border-emerald-400/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                            Live
                          </span>
                        )}
                        {reviewStatusOf(product) !== 'published' && (
                          <span className="rounded border border-amber-400/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                            {reviewStatusOf(product) === 'draft' ? 'Draft' : 'Needs review'}
                          </span>
                        )}
                        {product.featured && (
                          <span className="rounded border border-purple-400/30 bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-purple-300">
                            Featured
                          </span>
                        )}
                        {product.bestseller && (
                          <span className="rounded border border-sky-400/30 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-300">
                            Best
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">{formatDate(product.updatedAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/catalog/${product.slug}`}
                          target="_blank"
                          aria-label={`View ${product.name}`}
                          className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:border-sky-400/50 hover:text-sky-300"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setEditing(product)}
                          className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:border-sky-400/50 hover:text-white"
                          aria-label={`Edit ${product.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(product)}
                          className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:border-rose-500/50 hover:text-rose-300"
                          aria-label={`Delete ${product.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filtered.length === 0 && (
          <p className="px-4 py-12 text-center text-xs text-slate-500">
            No products match these filters.
          </p>
        )}

        <div className="border-t border-slate-800 px-4 py-2.5 text-[11px] text-slate-500">
          {filtered.length} of {products.length} products
        </div>
      </Panel>

      <Modal
        open={editing !== null}
        title={editing && editing !== 'new' ? 'Edit product' : 'New product'}
        onClose={() => setEditing(null)}
        wide
      >
        <ProductForm
          product={editing && editing !== 'new' ? editing : null}
          onSaved={handleSaved}
          onCancel={() => setEditing(null)}
        />
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete product"
        message={
          <>
            Are you sure you want to delete <strong className="text-white">{deleting?.name}</strong>?
            <br />
            This permanently removes it from the catalogue and from any guide page that references it.{' '}
            <strong className="text-white">This action cannot be undone — no backup is kept.</strong>
          </>
        }
        confirmLabel="Delete product"
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
      {error && deleting && (
        <div className="mt-3">
          <Banner tone="error">{error}</Banner>
        </div>
      )}
    </div>
  );
}
