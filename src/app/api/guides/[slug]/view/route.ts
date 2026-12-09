import { NextResponse, type NextRequest } from 'next/server';
import { incrementGuideView } from '@/lib/store/views';
import { getGuideBySlug } from '@/lib/guides';
import { checkRateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

/** Public, fire-and-forget read counter. Never throws at the client. */
export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { slug } = await context.params;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return NextResponse.json({ error: 'Invalid slug' }, { status: 400 });
    }

    // Best-effort throttle: view counts are analytics, not business data, so a
    // rejected increment simply returns 204 without disturbing the reader.
    const limit = checkRateLimit(`guide-view:${getClientIp(req)}`, 60, 60_000);
    if (!limit.allowed) return new NextResponse(null, { status: 204 });

    // Never create orphan counters for slugs that do not exist.
    const guide = await getGuideBySlug(slug);
    if (!guide) return new NextResponse(null, { status: 204 });

    return NextResponse.json({ views: await incrementGuideView(slug) });
  } catch {
    // 204 must not carry a body.
    return new NextResponse(null, { status: 204 });
  }
}
