import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { guardAdminApi } from '@/lib/auth-guard';
import { apiError, ensureWritableStore, readJsonBody } from '@/lib/api';
import { getSiteConfig, updateSiteConfig } from '@/lib/store/site-config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  return NextResponse.json({ config: getSiteConfig() });
}

export async function PUT(req: NextRequest) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  try {
    ensureWritableStore();
    const body = await readJsonBody(req);
    const config = updateSiteConfig(body);
    revalidatePath('/', 'layout');
    return NextResponse.json({ config });
  } catch (error) {
    return apiError(error);
  }
}
