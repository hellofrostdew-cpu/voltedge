import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Calendar, Clock, User, ChevronRight, Eye } from 'lucide-react';
import { getGuideBySlug } from '@/lib/guides';
import { getProductBySlug } from '@/lib/data/products';
import { languageAlternates } from '@/lib/i18n/config';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildArticleSchema,
  buildBreadcrumbSchema,
  type BreadcrumbItem,
} from '@/lib/structured-data';
import { Product } from '@/types/product';
import { TableOfContents } from '@/components/guides/TableOfContents';
import { MarkdownBody } from '@/components/guides/MarkdownBody';
import { GuideViewTracker } from '@/components/guides/GuideViewTracker';
import { buildFaqSchema, extractFaqItems } from '@/lib/faq';
import { ProductCard } from '@/components/catalog/ProductCard';
import { ProductDisclaimer } from '@/components/catalog/ProductDisclaimer';
import { Badge } from '@/components/ui/Badge';
import { SafeImage } from '@/components/ui/SafeImage';
import { getSiteConfigSafe } from '@/lib/data/site-config';
import { SHARE_IMAGE } from '@/lib/seo';

interface GuidePageProps {
  params: Promise<{ slug: string }>;
}

export const runtime = 'edge';

export async function generateMetadata({ params }: GuidePageProps): Promise<Metadata> {
  const { slug } = await params;

  try {
    const guide = await getGuideBySlug(slug);
    if (!guide) return { title: 'Guide Not Found' };

    return {
      title: guide.frontmatter.title,
      description: guide.frontmatter.excerpt,
      alternates: {
        canonical: `/guides/${guide.slug}`,
        languages: languageAlternates(`/guides/${guide.slug}`),
      },
      openGraph: {
        type: 'article',
        locale: 'en_US',
        siteName: 'VoltEdge',
        url: `/guides/${guide.slug}`,
        title: guide.frontmatter.title,
        description: guide.frontmatter.excerpt,
        images: [SHARE_IMAGE],
      },
    };
  } catch (error) {
    console.error('[metadata] guide metadata failed.', error);
    return { title: 'Buying Guide' };
  }
}

export default async function GuideDetailPage({ params }: GuidePageProps) {
  const { slug } = await params;
  const guide = await getGuideBySlug(slug);

  if (!guide) {
    notFound();
  }

  const config = await getSiteConfigSafe();
  const copy = config.siteCopy.guidePage;
  const { frontmatter, content, headings } = guide;
  const featuredProducts: Product[] = (
    await Promise.all(
      (frontmatter.featuredProducts || []).map((prodSlug) => getProductBySlug(prodSlug))
    )
  ).filter((p): p is Product => p !== undefined);

  const breadcrumbItems: BreadcrumbItem[] = [
    { name: 'Home', path: '/' },
    { name: 'Buying Guides', path: '/guides' },
    { name: frontmatter.title },
  ];

  const faqItems = extractFaqItems(content);
  const structuredData = [buildArticleSchema(guide), buildBreadcrumbSchema(breadcrumbItems)];
  if (faqItems.length > 0) structuredData.push(buildFaqSchema(faqItems));

  return (
    <article className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-12">
      <JsonLd data={structuredData} />
      <GuideViewTracker slug={slug} />
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400">
        <Link href="/" className="hover:text-sky-400">Home</Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
        <Link href="/guides" className="hover:text-sky-400">{copy.guidesBreadcrumbLabel}</Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
        <span className="text-slate-200 truncate max-w-xs">{frontmatter.title}</span>
      </nav>

      {/* Article Header */}
      <header className="max-w-3xl space-y-4">
        <Badge variant="violet">{copy.badge}</Badge>
        <h1 className="text-3xl sm:text-5xl font-extrabold text-white leading-tight">
          {frontmatter.title}
        </h1>
        <p className="text-base text-slate-300 leading-relaxed">
          {frontmatter.excerpt}
        </p>

        <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
            <User className="h-3.5 w-3.5 text-sky-400" /> {frontmatter.author} ({frontmatter.authorRole})
          </span>
          <span>•</span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 text-purple-400" /> Updated {frontmatter.updatedAt}
          </span>
          <span>•</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-emerald-400" /> {frontmatter.readingTime}
          </span>
          <span>•</span>
          <span className="inline-flex items-center gap-1">
            <Eye className="h-3.5 w-3.5 text-sky-400" /> {guide.views ?? 0} reads
          </span>
        </div>
      </header>

      {/* Cover Image */}
      <div className="relative h-72 sm:h-[420px] w-full overflow-hidden rounded-3xl border border-slate-800">
        <SafeImage
          src={frontmatter.coverImage}
          alt={frontmatter.title}
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
      </div>

      {/* Main Content + Sidebar Grid */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left: Sticky Table of Contents */}
        <aside className="lg:col-span-4 order-2 lg:order-1">
          <div className="sticky top-24 space-y-6">
            <TableOfContents headings={headings} headingLabel={copy.tocHeading} />

            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 text-xs text-slate-400 space-y-2">
              <p className="font-bold text-white">{copy.sidebarHeading}</p>
              <p className="leading-relaxed">{copy.sidebarBody}</p>
            </div>
          </div>
        </aside>

        {/* Right: Markdown Body */}
        <div className="lg:col-span-8 order-1 lg:order-2">
          <div className="prose-tech rounded-3xl border border-slate-800/90 bg-slate-900/40 p-6 sm:p-10">
            <MarkdownBody content={content} />
          </div>
        </div>
      </div>

      {/* Embedded Featured Hardware Cards */}
      {featuredProducts.length > 0 && (
        <section className="pt-10 border-t border-slate-800">
          <div className="mb-6">
            <Badge variant="electric" className="mb-2">{copy.featuredBadge}</Badge>
            <h2 className="text-2xl font-extrabold text-white">
              {copy.picksHeading}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                placement="guide"
                sourceGuideSlug={slug}
              />
            ))}
          </div>
          <ProductDisclaimer />
        </section>
      )}
    </article>
  );
}
