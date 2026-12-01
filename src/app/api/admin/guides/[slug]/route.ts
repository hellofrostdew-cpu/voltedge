import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { guardAdminApi } from '@/lib/auth-guard';
import { apiError, ensureWritableStore, readJsonBody } from '@/lib/api';
import { deleteGuide, getGuideInput, updateGuide } from '@/lib/guides';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  const { slug } = await context.params;
  const guide = await getGuideInput(slug);
  if (!guide) return NextResponse.json({ error: 'Guide not found.' }, { status: 404 });
  return NextResponse.json({ guide });
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  try {
    await ensureWritableStore();
    const { slug } = await context.params;
    const body = await readJsonBody(req);
    const guide = await updateGuide(slug, body.guide ?? body);
    revalidatePath('/', 'layout');
    return NextResponse.json({ slug: guide.slug });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  try {
    await ensureWritableStore();
    const { slug } = await context.params;
    await deleteGuide(slug);
    revalidatePath('/', 'layout');
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
