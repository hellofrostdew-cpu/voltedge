'use client';

import React, { useEffect, useRef } from 'react';
import type { HeroMediaType } from '@/types/site-config';

/**
 * Full-bleed hero media layer.
 *
 * Renders nothing for the gradient treatment or when no URL is set. The video
 * is forced to play after mount (some browsers ignore the muted autoplay hint
 * during hydration) and pauses for visitors who prefer reduced motion, leaving
 * the poster frame visible.
 */
export function HeroMedia({
  type,
  url,
  poster,
  className,
}: {
  type: HeroMediaType;
  url?: string;
  poster?: string;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (type !== 'video') return;
    const video = videoRef.current;
    if (!video) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const sync = () => {
      if (motion.matches) {
        video.pause();
        return;
      }
      void video.play().catch(() => {
        /* Autoplay blocked — the poster stays visible. */
      });
    };

    sync();
    motion.addEventListener?.('change', sync);
    return () => motion.removeEventListener?.('change', sync);
  }, [type, url]);

  if (!url || type === 'gradient') return null;

  if (type === 'image') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="" aria-hidden="true" className={className} loading="lazy" decoding="async" />
    );
  }

  return (
    <video
      key={url}
      ref={videoRef}
      src={url}
      poster={poster || undefined}
      autoPlay
      loop
      muted
      playsInline
      preload="metadata"
      aria-hidden="true"
      tabIndex={-1}
      className={className}
    />
  );
}
