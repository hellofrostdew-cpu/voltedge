import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { guardAdminApi } from '@/lib/auth-guard';
import { apiError, ensureWritableStore, readJsonBody } from '@/lib/api';
import { createProduct, readProducts } from '@/lib/store/products';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  return NextResponse.json({ products: readProducts() });
}

export async function POST(req: NextRequest) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  try {
    ensureWritableStore();
    const body = await readJsonBody(req);
    const product = createProduct(body);
    revalidatePath('/', 'layout');
    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
