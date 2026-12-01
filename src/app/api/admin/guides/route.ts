import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { guardAdminApi } from '@/lib/auth-guard';
import { apiError, ensureWritableStore, readJsonBody } from '@/lib/api';
import { createGuide, getAllGuides, getGuideInput } from '@/lib/guides';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  const slug = req.nextUrl.searchParams.get('slug');
  if (slug) {
    const guide = await getGuideInput(slug);
    if (!guide) return NextResponse.json({ error: 'Guide not found.' }, { status: 404 });
    return NextResponse.json({ guide });
  }

  return NextResponse.json({
    guides: await getAllGuides(),
  });
}

export async function POST(req: NextRequest) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  try {
    await ensureWritableStore();
    const body = await readJsonBody(req);
    const guide = await createGuide(body.guide ?? body);
    revalidatePath('/', 'layout');
    return NextResponse.json({ slug: guide.slug }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
