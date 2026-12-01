/**
 * Session + password primitives.
 *
 * Uses only Web Crypto (globalThis.crypto) so the exact same module works in
 * the Edge middleware runtime, in route handlers and in Node. No node:crypto.
 */

export const SESSION_COOKIE = 've_admin_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours

const DEV_PASSWORD = 'voltedge-dev';
const DEV_SECRET = 'voltedge-dev-session-secret-change-me';

interface SessionPayload {
  sub: 'admin';
  iat: number;
  exp: number;
}

/**
 * Returns the configured password, or null when authentication is impossible.
 *
 * Production refuses to fall back to a shared default — a hardcoded password is
 * a public vulnerability. Development gets a documented fallback so a fresh
 * clone is usable immediately.
 */
export function getAdminPassword(): string | null {
  const configured = process.env.ADMIN_PASSWORD?.trim();
  if (configured && configured.length >= 8) return configured;
  if (configured && configured.length > 0 && process.env.NODE_ENV !== 'production') {
    return configured;
  }
  if (process.env.NODE_ENV !== 'production') return DEV_PASSWORD;
  return null;
}

export function isProductionWithoutPassword(): boolean {
  return process.env.NODE_ENV === 'production' && getAdminPassword() === null;
}

function sessionSecret(): string | null {
  const configured = process.env.ADMIN_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;
  if (process.env.NODE_ENV !== 'production') return DEV_SECRET;
  return null;
}

/* ------------------------------ encoding --------------------------------- */

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(value: string): Uint8Array {
  const normalised = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalised + '='.repeat((4 - (normalised.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Length-independent comparison: no early exit, so timing leaks no prefix. */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  const length = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < length; i += 1) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function sign(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return bytesToBase64Url(new Uint8Array(signature));
}

/* ------------------------------- session --------------------------------- */

export async function checkPassword(candidate: string): Promise<boolean> {
  const expected = getAdminPassword();
  if (!expected || !candidate) return false;
  const [candidateHash, expectedHash] = await Promise.all([
    sha256Hex(candidate),
    sha256Hex(expected),
  ]);
  return timingSafeEqualStrings(candidateHash, expectedHash);
}

export async function createSessionToken(): Promise<string | null> {
  const secret = sessionSecret();
  if (!secret) return null;

  const issuedAt = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: 'admin',
    iat: issuedAt,
    exp: issuedAt + SESSION_TTL_SECONDS,
  };
  const encoded = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await sign(encoded, secret);
  return `${encoded}.${signature}`;
}

export async function verifySessionToken(token?: string | null): Promise<boolean> {
  if (!token) return false;
  const secret = sessionSecret();
  if (!secret) return false;

  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return false;

  const expected = await sign(encoded, secret);
  if (!timingSafeEqualStrings(signature, expected)) return false;

  try {
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(encoded))) as SessionPayload;
    if (payload.sub !== 'admin') return false;
    return payload.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}
