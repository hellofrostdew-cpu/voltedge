import { NextResponse, type NextRequest } from 'next/server';
import { incrementGuideView } from '@/lib/store/views';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

/** Public, fire-and-forget read counter. Never throws at the client. */
export async function POST(_req: NextRequest, context: RouteContext) {
  try {
    const { slug } = await context.params;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return NextResponse.json({ error: 'Invalid slug' }, { status: 400 });
    }
    return NextResponse.json({ views: await incrementGuideView(slug) });
  } catch {
    return NextResponse.json({ views: null }, { status: 204 });
  }
}
