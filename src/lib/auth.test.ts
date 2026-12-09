import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  checkPassword,
  createSessionToken,
  timingSafeEqualStrings,
  verifySessionToken,
} from './auth';

describe('timingSafeEqualStrings', () => {
  it('compares equal and unequal strings', () => {
    expect(timingSafeEqualStrings('abc', 'abc')).toBe(true);
    expect(timingSafeEqualStrings('abc', 'abd')).toBe(false);
    expect(timingSafeEqualStrings('abc', 'abcd')).toBe(false);
  });
});

describe('admin sessions', () => {
  const originalPassword = process.env.ADMIN_PASSWORD;

  beforeEach(() => {
    process.env.ADMIN_PASSWORD = 'test-password-123';
  });

  afterEach(() => {
    if (originalPassword === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = originalPassword;
  });

  it('accepts the configured password and rejects others', async () => {
    await expect(checkPassword('test-password-123')).resolves.toBe(true);
    await expect(checkPassword('wrong')).resolves.toBe(false);
    await expect(checkPassword('')).resolves.toBe(false);
  });

  it('creates a token that verifies', async () => {
    const token = await createSessionToken();
    expect(token).toBeTruthy();
    await expect(verifySessionToken(token)).resolves.toBe(true);
  });

  it('rejects tampered or malformed tokens', async () => {
    const token = (await createSessionToken()) as string;
    await expect(verifySessionToken(`${token}x`)).resolves.toBe(false);
    await expect(verifySessionToken('not-a-token')).resolves.toBe(false);
    await expect(verifySessionToken(null)).resolves.toBe(false);
    await expect(verifySessionToken(undefined)).resolves.toBe(false);
  });
});
