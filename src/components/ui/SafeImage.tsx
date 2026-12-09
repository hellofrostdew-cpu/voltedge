import React from 'react';
import Image from 'next/image';

/**
 * Image renderer that tolerates arbitrary admin-supplied URLs.
 *
 * next/image only accepts hostnames listed in next.config.ts. Rather than
 * opening the optimiser to every host (an SSRF vector), unknown remote images
 * fall back to a plain lazy <img>. Known CDNs keep full optimisation.
 */

const OPTIMISED_HOSTS = new Set([
  'images.unsplash.com',
  'ae01.alicdn.com',
  'cdn.shopify.com',
]);

interface SafeImageProps {
  src?: string;
  alt: string;
  fill?: boolean;
  width?: number;
  height?: number;
  sizes?: string;
  priority?: boolean;
  className?: string;
}

const FALLBACK_SRC = '/placeholder-product.svg';

export function SafeImage({
  src,
  alt,
  fill = false,
  width,
  height,
  sizes,
  priority = false,
  className,
}: SafeImageProps) {
  const resolved = src && src.trim() ? src.trim() : FALLBACK_SRC;

  let hostname = '';
  try {
    hostname = new URL(resolved, 'https://local.invalid').hostname;
  } catch {
    hostname = '';
  }

  const optimisable = resolved.startsWith('/') || OPTIMISED_HOSTS.has(hostname);

  if (optimisable) {
    return (
      <Image
        src={resolved}
        alt={alt}
        fill={fill}
        width={fill ? undefined : width ?? 800}
        height={fill ? undefined : height ?? 600}
        sizes={sizes}
        priority={priority}
        className={className}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolved}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      className={className}
      style={
        fill
          ? { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }
          : undefined
      }
    />
  );
}
