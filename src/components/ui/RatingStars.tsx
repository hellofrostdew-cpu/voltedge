import React from 'react';
import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

interface RatingStarsProps {
  rating: number;
  reviewCount?: number;
  className?: string;
}

/** Show a saved rating to at most two decimals, keeping one-decimal values unchanged. */
export function formatRating(rating: number): string {
  const twoDecimals = rating.toFixed(2);
  return twoDecimals.endsWith('0') ? rating.toFixed(1) : twoDecimals;
}

export function RatingStars({ rating, reviewCount, className }: RatingStarsProps) {
  if (rating <= 0) return null;
  return (
    <div className={cn('inline-flex items-center gap-1.5 text-xs', className)}>
      <div className="flex items-center text-amber-400">
        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
        <span className="ml-1 font-bold text-slate-100">{formatRating(rating)}</span>
      </div>
      {reviewCount !== undefined && reviewCount > 0 && (
        <span className="text-slate-400">({reviewCount})</span>
      )}
    </div>
  );
}
