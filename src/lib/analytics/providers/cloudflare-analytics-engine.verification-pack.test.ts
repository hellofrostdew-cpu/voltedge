import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CLOUDFLARE_ANALYTICS_ENGINE_BLOBS,
  CLOUDFLARE_ANALYTICS_ENGINE_DOUBLES,
} from './cloudflare-analytics-engine';

const sql = readFileSync(new URL('../../../../tests/cloudflare-analytics-engine/sql/verify-voltedge-test.sql', import.meta.url), 'utf8');
const executableSql = sql
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/--.*$/gm, '');
const runbook = readFileSync(new URL('../../../../docs/cloudflare-analytics-engine-test.md', import.meta.url), 'utf8');
const testRunner = readFileSync(new URL('../../../../tests/cloudflare-analytics-engine/send-test-events.mjs', import.meta.url), 'utf8');

describe('Cloudflare Analytics Engine verification pack', () => {
  it('SQL references only actual stable schema + no mutation + no production', () => {
    const blobColumns = [...sql.matchAll(/\bblob(\d+)\b/g)].map((match) => Number(match[1]));
    const doubleColumns = [...sql.matchAll(/\bdouble(\d+)\b/g)].map((match) => Number(match[1]));
    expect(Math.max(...blobColumns)).toBeLessThanOrEqual(CLOUDFLARE_ANALYTICS_ENGINE_BLOBS.length);
    expect(Math.max(...doubleColumns)).toBeLessThanOrEqual(CLOUDFLARE_ANALYTICS_ENGINE_DOUBLES.length);
    expect(Math.min(...blobColumns)).toBeGreaterThan(0);
    expect(Math.min(...doubleColumns)).toBeGreaterThan(0);

    expect(executableSql).not.toMatch(/\b(DROP|DELETE|TRUNCATE|INSERT|UPDATE|ALTER|CREATE)\b/i);
    expect(sql).not.toContain('voltedge_prod');
    expect(sql).toContain('FROM voltedge_test');
    expect(sql).not.toContain('resultCountSlotForReferenceOnly');
  });

  it('maps printed blob + double documentation to actual adapter order', () => {
    const printedRunbook = runbook.replace(/\s+/g, ' ');
    for (let index = 0; index < CLOUDFLARE_ANALYTICS_ENGINE_BLOBS.length; index += 1) {
      expect(printedRunbook).toContain(`blob${index + 1} ${CLOUDFLARE_ANALYTICS_ENGINE_BLOBS[index]}`);
    }
    for (let index = 0; index < CLOUDFLARE_ANALYTICS_ENGINE_DOUBLES.length; index += 1) {
      expect(printedRunbook).toContain(`double${index + 1} ${CLOUDFLARE_ANALYTICS_ENGINE_DOUBLES[index]}`);
    }
  });

  it('test event runner is test-only + safe + no retry + no extra event + no PII', () => {
    expect(testRunner).toContain("ANALYTICS_TEST_CONFIRM !== 'voltedge_test'");
    expect(testRunner).toContain("PRODUCTION_URLS = new Set(['https://voltedge-dy4.pages.dev'])");
    expect(testRunner).toContain("'affiliate_click'");
    expect(testRunner).toContain("'product_view'");
    expect(testRunner).toContain("'guide_view'");
    expect(testRunner).toContain("'search_query'");
    expect(testRunner).toContain("'search_no_results'");
    expect(testRunner).toContain("'faq_open'");
    expect(testRunner).toContain("'cta_click'");
    expect(testRunner).not.toMatch(/\b(email|phone|address|password|secret|token|renderedContent|sessionReplay|revenue|conversion)\s*:/i);
    // No retry argument/loop. Check no second fetch per event.
    expect(testRunner.match(/\bfetch\(/g)).toHaveLength(1);
  });
});
