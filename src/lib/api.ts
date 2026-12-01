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
  console.error('[admin-api]', error);

  return NextResponse.json({ error: message }, { status: 500 });
}

/** Fails fast with a clear message before an admin save is attempted. */
export async function ensureWritableStore(): Promise<void> {
  await assertWritable();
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
