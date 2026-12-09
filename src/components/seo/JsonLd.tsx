import React from 'react';

/**
 * Renders Schema.org JSON-LD.
 *
 * `<` is escaped to `\u003c` so a value containing `</script>` cannot break out
 * of the script tag. Pass one object or an array of graphs.
 */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
