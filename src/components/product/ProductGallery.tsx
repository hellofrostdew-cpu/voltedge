'use client';

import React, { useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { SafeImage } from '@/components/ui/SafeImage';

interface ProductGalleryProps {
  images: string[];
  name: string;
  children?: ReactNode;
}

export function ProductGallery({ images, name, children }: ProductGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const selectedIndex = Math.min(activeIndex, Math.max(images.length - 1, 0));
  const selectedImage = images[selectedIndex];

  return (
    <div className="space-y-4">
      <div className="relative h-80 sm:h-[420px] w-full overflow-hidden rounded-3xl border border-slate-800 bg-slate-950">
        <SafeImage
          src={selectedImage}
          alt={
            images.length > 1
              ? `${name} — view ${selectedIndex + 1} of ${images.length}`
              : name
          }
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 50vw"
          className="object-cover"
        />
        {children}
      </div>

      {images.length > 1 && (
        <div className="grid grid-cols-2 gap-4" role="group" aria-label={`${name} images`}>
          {images.map((imgUrl, idx) => {
            const isSelected = idx === selectedIndex;

            return (
              <button
                key={`${imgUrl}-${idx}`}
                type="button"
                aria-label={`View image ${idx + 1} of ${images.length}: ${name}`}
                aria-pressed={isSelected}
                onClick={() => setActiveIndex(idx)}
                className={`relative h-28 overflow-hidden rounded-2xl border bg-slate-950 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${
                  isSelected
                    ? 'border-sky-400 ring-2 ring-sky-400 ring-offset-2 ring-offset-slate-950'
                    : 'border-slate-800 hover:border-slate-600'
                }`}
              >
                <SafeImage
                  src={imgUrl}
                  alt={`${name} view ${idx + 1}`}
                  fill
                  sizes="25vw"
                  className={`object-cover transition ${
                    isSelected ? 'opacity-100' : 'opacity-70 hover:opacity-100'
                  }`}
                />
                {isSelected && (
                  <span
                    className="absolute right-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-sky-400 text-slate-950 shadow-lg"
                    aria-hidden="true"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
