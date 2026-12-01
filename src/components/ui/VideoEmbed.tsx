import React from 'react';
import { parseVideoUrl } from '@/lib/video';
import { cn } from '@/lib/utils';

/**
 * Responsive showcase video.
 *
 * Renders nothing when the URL is not a supported provider, so a stale admin
 * value can never leave a broken player on the page.
 */
export function VideoEmbed({
  url,
  title,
  poster,
  className,
}: {
  url?: string;
  title: string;
  poster?: string;
  className?: string;
}) {
  const video = parseVideoUrl(url);
  if (!video) return null;

  return (
    <div
      className={cn(
        'relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-950',
        className
      )}
    >
      {video.kind === 'mp4' ? (
        <video
          controls
          playsInline
          preload="metadata"
          poster={poster}
          className="h-full w-full object-contain"
        >
          <source src={video.src} type="video/mp4" />
          Your browser does not support embedded video.
        </video>
      ) : (
        <iframe
          src={video.src}
          title={`${title} — video review`}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 h-full w-full"
        />
      )}
    </div>
  );
}
