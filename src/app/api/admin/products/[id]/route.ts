import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { guardAdminApi } from '@/lib/auth-guard';
import { apiError, ensureWritableStore, readJsonBody } from '@/lib/api';
import { deleteProduct, updateProduct } from '@/lib/store/products';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  try {
    await ensureWritableStore();
    const { id } = await context.params;
    const body = await readJsonBody(req);
    const product = await updateProduct(id, body);
    revalidatePath('/', 'layout');
    return NextResponse.json({ product });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  try {
    await ensureWritableStore();
    const { id } = await context.params;
    await deleteProduct(id);
    revalidatePath('/', 'layout');
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
