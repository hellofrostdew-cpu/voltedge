import React from 'react';
import Link from 'next/link';
import {
  Package,
  BookOpen,
  Eye,
  Star,
  ArrowRight,
  Plus,
  ShieldCheck,
  Lock,
  ExternalLink,
  BarChart3,
} from 'lucide-react';
import { readProducts } from '@/lib/store/products';
import { getSiteConfig } from '@/lib/store/site-config';
import { getAllGuides } from '@/lib/guides';
import { getLowestPriceOffer } from '@/lib/pricing';
import { formatPrice } from '@/lib/utils';
import { PageHeader, Panel, StatCard, Badge } from './dashboard-ui';

export const runtime = 'edge';

export default async function AdminDashboardPage() {
  const [products, guides, config] = await Promise.all([
    readProducts(),
    getAllGuides(),
    getSiteConfig(),
  ]);

  const visible = products.filter((product) => product.visible !== false);
  const featured = products.filter((product) => product.featured);
  const hidden = products.length - visible.length;
  const totalViews = guides.reduce((sum, guide) => sum + (guide.views ?? 0), 0);
  const recent = [...products]
    .sort((a, b) => new Date(b.updatedAt ?? 0).getTime() - new Date(a.updatedAt ?? 0).getTime())
    .slice(0, 5);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        description="Live control over every product, price, guide and banner on VoltEdge."
        actions={
          <>
            <Link
              href="/admin/products?new=1"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 px-4 py-2 text-xs font-extrabold text-slate-950 hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" /> New product
            </Link>
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400/50"
            >
              <ExternalLink className="h-3.5 w-3.5" /> View site
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Products"
          value={products.length}
          hint={`${visible.length} live · ${hidden} hidden`}
          tone="sky"
        />
        <StatCard label="Featured deals" value={featured.length} hint="Shown on the homepage" tone="violet" />
        <StatCard label="Guides" value={guides.length} hint="Markdown articles" tone="emerald" />
        <StatCard label="Total reads" value={totalViews} hint="Across all guides" tone="sky" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
              Recently updated products
            </h2>
            <Link href="/admin/products" className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-400 hover:underline">
              Manage all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {recent.length === 0 ? (
            <p className="px-5 py-10 text-center text-xs text-slate-500">
              No products yet. <Link href="/admin/products?new=1" className="text-sky-400">Add the first one.</Link>
            </p>
          ) : (
            <ul className="divide-y divide-slate-800/80">
              {recent.map((product) => {
                const best = getLowestPriceOffer(product);
                return (
                  <li key={product.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-sky-400">
                      <Package className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-100">{product.name}</p>
                      <p className="truncate text-[11px] text-slate-500">
                        {product.brand} · {product.category} · {formatPrice(best.price)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {product.featured && <Badge tone="violet">Featured</Badge>}
                      {product.visible === false && <Badge tone="slate">Hidden</Badge>}
                      <Link
                        href={`/admin/products?id=${encodeURIComponent(product.id)}`}
                        className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-sky-400/50 hover:text-white"
                      >
                        Edit
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel className="p-5">
            <h2 className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-200">
              <BarChart3 className="h-4 w-4 text-sky-400" /> Analytics
            </h2>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Product views, affiliate clicks and search terms from Cloudflare Analytics Engine, in
              one consent-gated dashboard.
            </p>
            <Link
              href="/admin/analytics"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-sky-400 hover:underline"
            >
              Open analytics <ArrowRight className="h-3 w-3" />
            </Link>
          </Panel>

          <Panel className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-200">
              <BookOpen className="h-4 w-4 text-purple-400" /> Guides
            </h2>
            <ul className="space-y-2.5">
              {guides.slice(0, 3).map((guide) => (
                <li key={guide.slug} className="flex items-start justify-between gap-3">
                  <Link
                    href={`/admin/guides?slug=${encodeURIComponent(guide.slug)}`}
                    className="line-clamp-2 text-[11px] font-medium leading-snug text-slate-300 hover:text-sky-400"
                  >
                    {guide.frontmatter.title}
                  </Link>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-slate-500">
                    <Eye className="h-3 w-3" /> {guide.views ?? 0}
                  </span>
                </li>
              ))}
              {guides.length === 0 && <li className="text-[11px] text-slate-500">No guides yet.</li>}
            </ul>
            <Link
              href="/admin/guides"
              className="mt-4 inline-flex items-center gap-1 text-[11px] font-bold text-sky-400 hover:underline"
            >
              Open guides manager <ArrowRight className="h-3 w-3" />
            </Link>
          </Panel>

          <Panel className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-200">
              <Star className="h-4 w-4 text-emerald-400" /> Homepage copy
            </h2>
            <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-400">
              {config.hero.headlinePrefix}{' '}
              <span className="text-sky-300">{config.hero.headlineHighlight}</span>
            </p>
            <p className="mt-2 text-[10px] text-slate-500">
              Announcement bar: {config.announcement.visible ? 'visible' : 'hidden'}
            </p>
            <Link
              href="/admin/content"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-sky-400 hover:underline"
            >
              Edit site text <ArrowRight className="h-3 w-3" />
            </Link>
          </Panel>

          <Panel className="border-emerald-500/30 bg-emerald-500/5 p-5">
            <h2 className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
              <ShieldCheck className="h-4 w-4" /> Compliance locks
            </h2>
            <ul className="space-y-2 text-[11px] leading-relaxed text-emerald-200/80">
              <li className="flex gap-2">
                <Lock className="mt-0.5 h-3 w-3 shrink-0" />
                FTC disclosure text is editable in Content → Shared page copy. Blank values are rejected and a compiled legal fallback always renders.
              </li>
              <li className="flex gap-2">
                <Lock className="mt-0.5 h-3 w-3 shrink-0" />
                Awin Publisher ID is read from the environment and is not shown on public pages.
              </li>
              <li className="flex gap-2">
                <Lock className="mt-0.5 h-3 w-3 shrink-0" />
                Affiliate links always emit <code>rel=&quot;nofollow sponsored noopener noreferrer&quot;</code>.
              </li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
