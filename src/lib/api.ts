import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { StoreError } from '@/lib/store/errors';
import { assertWritable } from '@/lib/store/db';

/** Maps thrown errors onto safe, actionable JSON responses. */
export function apiError(error: unknown): NextResponse {
  if (error instanceof StoreError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid input' }, { status: 400 });
  }

  const message = error instanceof Error ? error.message : 'Unexpected server error';
  const readOnly = /EROFS|EACCES|EPERM|read-only file system/i.test(message);
  console.error('[admin-api]', error);

  return NextResponse.json(
    {
      error: readOnly
        ? 'The data directory is not writable on this host. The JSON store needs a persistent writable disk (it will not work on serverless hosting).'
        : message,
    },
    { status: 500 }
  );
}

/** Fails fast with a clear message instead of a raw EROFS from a save. */
export function ensureWritableStore(): void {
  try {
    assertWritable();
  } catch {
    throw new StoreError(
      'The data directory is not writable on this host. Use a persistent disk (local/VPS/Docker), not serverless hosting.',
      503
    );
  }
}

export async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new Error('Expected a JSON object');
    }
    return body as Record<string, unknown>;
  } catch {
    throw new StoreError('Request body must be a JSON object.', 400);
  }
}
