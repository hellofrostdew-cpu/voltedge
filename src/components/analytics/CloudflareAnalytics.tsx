import Script from 'next/script';

/**
 * Cloudflare Web Analytics beacon (cookie-less, no consent banner required).
 *
 * Enable it in Cloudflare → Web Analytics, then set
 * `NEXT_PUBLIC_CF_ANALYTICS_TOKEN` to the site token in the Pages environment.
 * When the variable is absent (local dev, previews) nothing is injected.
 *
 * If you instead enable "Web Analytics" directly on the Pages project,
 * Cloudflare injects its own beacon — keep only one mechanism to avoid double
 * counting. This component is the explicit, auditable path.
 */
export function CloudflareAnalytics() {
  const token = process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN?.trim();
  if (!token) return null;

  return (
    <Script
      src="https://static.cloudflareinsights.com/beacon.min.js"
      strategy="afterInteractive"
      data-cf-beacon={JSON.stringify({ token })}
    />
  );
}
