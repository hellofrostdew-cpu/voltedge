import { createHash } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiError, readJsonBody } from '@/lib/api';
import { SESSION_COOKIE } from '@/lib/auth';
import { guardAdminApi } from '@/lib/auth-guard';
import { checkRateLimit } from '@/lib/rate-limit';
import { scrapeProduct } from '@/lib/scrape';
import { ScrapeError } from '@/lib/scrape/guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  url: z.string().trim().min(4).max(2000),
});

/** POST /api/admin/scrape-product — session-guarded, read-only import. */
export async function POST(req: NextRequest) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  const token = req.cookies.get(SESSION_COOKIE)?.value ?? 'anonymous';
  const rateKey = `scrape:${createHash('sha256').update(token).digest('hex').slice(0, 24)}`;
  const limit = checkRateLimit(rateKey, 10, 60_000);

  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many import attempts. Try again in ${limit.retryAfterSeconds}s.`,
      },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
    );
  }

  try {
    const body = await readJsonBody(req);
    const parsed = bodySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Paste a valid product URL (or Awin link).' },
        { status: 400 }
      );
    }

    const result = await scrapeProduct(parsed.data.url);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ScrapeError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    return apiError(error);
  }
}
