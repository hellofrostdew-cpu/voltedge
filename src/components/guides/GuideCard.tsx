import React from 'react';
import Link from 'next/link';
import { Clock, ArrowRight, Calendar, Eye } from 'lucide-react';
import { Guide } from '@/types/guide';
import { CategoryInfo } from '@/types/product';
import { Badge } from '@/components/ui/Badge';
import { SafeImage } from '@/components/ui/SafeImage';
import { SiteCopy } from '@/types/site-config';
import { DEFAULT_SITE_COPY } from '@/lib/store/default-site-config';

interface GuideCardProps {
  guide: Guide;
  categories: CategoryInfo[];
  siteCopy?: SiteCopy;
}

export function GuideCard({ guide, categories, siteCopy = DEFAULT_SITE_COPY }: GuideCardProps) {
  const copy = siteCopy.guideCard;
  const { slug, frontmatter } = guide;
  const category = categories.find((entry) => entry.id === frontmatter.category);

  return (
    <Link
      href={`/guides/${slug}`}
      className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/60 overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:border-purple-400/50 hover:shadow-violet-glow"
    >
      <div>
        <div className="relative h-52 w-full overflow-hidden bg-slate-950">
          <SafeImage
            src={frontmatter.coverImage}
            alt={frontmatter.title}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent" />
          <div className="absolute top-3 left-3">
            <Badge variant="violet">{category?.shortName || copy.fallbackCategoryLabel}</Badge>
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center gap-3 text-[11px] text-slate-400 mb-2">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3 text-sky-400" /> {frontmatter.updatedAt}
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 text-purple-400" /> {frontmatter.readingTime}
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3 w-3 text-emerald-400" /> {guide.views ?? 0}
            </span>
          </div>

          <h3 className="text-lg font-bold text-white group-hover:text-sky-400 transition-colors line-clamp-2">
            {frontmatter.title}
          </h3>
          <p className="mt-2 text-xs text-slate-400 line-clamp-3 leading-relaxed">
            {frontmatter.excerpt}
          </p>
        </div>
      </div>

      <div className="border-t border-slate-800/80 px-5 py-3.5 flex items-center justify-between text-xs">
        <span className="text-slate-300 font-medium">{copy.authorPrefix} {frontmatter.author}</span>
        <span className="inline-flex items-center gap-1 font-bold text-sky-400 group-hover:translate-x-1 transition-transform">
          {copy.readGuideLabel} <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  );
}
