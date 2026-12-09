'use client';

import React, { useEffect } from 'react';
import { DEFAULT_LOCALE, LOCALE_DIRECTION } from '@/lib/i18n/config';

/**
 * Last-resort boundary. Replaces the root layout when the layout itself fails,
 * so it must render its own <html>/<body> and cannot rely on the site's CSS or
 * fonts. Styling is intentionally inline for that reason.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[global-error]', error);
  }, [error]);

  return (
    <html lang={DEFAULT_LOCALE} dir={LOCALE_DIRECTION[DEFAULT_LOCALE]}>
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0B0F17',
          color: '#f8fafc',
          fontFamily:
            'system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif',
          padding: '2rem',
        }}
      >
        <main style={{ maxWidth: '32rem', textAlign: 'center' }}>
          <div
            aria-hidden="true"
            style={{
              width: '4rem',
              height: '4rem',
              margin: '0 auto 1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '1rem',
              border: '1px solid rgba(251, 191, 36, 0.35)',
              background: 'rgba(245, 158, 11, 0.12)',
              color: '#fbbf24',
              fontSize: '2rem',
              fontWeight: 800,
            }}
          >
            !
          </div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, margin: '0 0 0.5rem' }}>
            Something went wrong
          </h1>
          <p style={{ margin: '0 0 1.5rem', color: '#94a3b8', fontSize: '0.9rem' }}>
            The site hit an unexpected error while loading. Please try again.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={reset}
              style={{
                cursor: 'pointer',
                border: 'none',
                borderRadius: '0.75rem',
                padding: '0.75rem 1.5rem',
                fontSize: '0.8rem',
                fontWeight: 800,
                color: '#020617',
                background: 'linear-gradient(90deg, #38bdf8, #2563eb)',
              }}
            >
              Try again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- global-error replaces the root layout, so the Next router/Link is unavailable. */}
            <a
              href="/"
              style={{
                borderRadius: '0.75rem',
                padding: '0.75rem 1.25rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#e2e8f0',
                textDecoration: 'none',
                border: '1px solid #334155',
                background: '#0f172a',
              }}
            >
              Back to home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
