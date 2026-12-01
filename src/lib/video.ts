/**
 * Single source of truth for showcase-video URL handling.
 *
 * Shared by Zod validation (admin writes) and the embeds (public pages and the
 * admin preview), so what passes validation is exactly what can be rendered.
 */

export type VideoKind = 'youtube' | 'vimeo' | 'mp4';

export interface VideoEmbed {
  kind: VideoKind;
  /** Safe URL to put in the iframe src / video src. */
  src: string;
  /** Original, normalised watch URL (for "open in new tab" fallbacks). */
  watchUrl: string;
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,20}$/;
const VIMEO_ID = /^\d{4,12}$/;

function youtubeIdFromUrl(url: URL): string | null {
  const host = url.hostname.replace(/^www\.|^m\./, '');

  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0];
    return id && YOUTUBE_ID.test(id) ? id : null;
  }

  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') {
      const id = url.searchParams.get('v');
      return id && YOUTUBE_ID.test(id) ? id : null;
    }
    const match = url.pathname.match(/^\/(?:embed|shorts|v)\/([A-Za-z0-9_-]{6,20})$/);
    return match ? match[1] : null;
  }

  return null;
}

function vimeoIdFromUrl(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'player.vimeo.com') {
    const match = url.pathname.match(/^\/video\/(\d{4,12})$/);
    return match ? match[1] : null;
  }
  if (host === 'vimeo.com') {
    const match = url.pathname.match(/^\/(\d{4,12})$/);
    return match ? match[1] : null;
  }
  return null;
}

export function parseVideoUrl(raw?: string | null): VideoEmbed | null {
  const value = raw?.trim();
  if (!value) return null;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:') return null;

  const youtubeId = youtubeIdFromUrl(url);
  if (youtubeId) {
    return {
      kind: 'youtube',
      src: `https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&modestbranding=1`,
      watchUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
    };
  }

  const vimeoId = vimeoIdFromUrl(url);
  if (vimeoId) {
    return {
      kind: 'vimeo',
      src: `https://player.vimeo.com/video/${vimeoId}`,
      watchUrl: `https://vimeo.com/${vimeoId}`,
    };
  }

  if (/\.mp4$/i.test(url.pathname)) {
    return { kind: 'mp4', src: url.toString(), watchUrl: url.toString() };
  }

  return null;
}

export const VIDEO_HINT =
  'Supported: YouTube (watch / youtu.be / shorts), Vimeo, or a direct https .mp4 file.';
