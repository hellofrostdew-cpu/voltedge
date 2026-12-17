import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  checkPassword,
  createSessionToken,
  getAdminPassword,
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

describe('admin authentication configuration', () => {
  const originalPassword = process.env.ADMIN_PASSWORD;
  const originalSecret = process.env.ADMIN_SESSION_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;

  function restore(name: string, value: string | undefined) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }

  function setNodeEnv(value: string) {
    (process.env as Record<string, string | undefined>).NODE_ENV = value;
  }

  beforeEach(() => {
    process.env.ADMIN_PASSWORD = 'test-password-123';
    process.env.ADMIN_SESSION_SECRET = 'test-session-secret-1234567890';
  });

  afterEach(() => {
    restore('ADMIN_PASSWORD', originalPassword);
    restore('ADMIN_SESSION_SECRET', originalSecret);
    restore('NODE_ENV', originalNodeEnv);
  });

  it('accepts the configured password and rejects others', async () => {
    await expect(checkPassword('test-password-123')).resolves.toBe(true);
    await expect(checkPassword('wrong')).resolves.toBe(false);
    await expect(checkPassword('')).resolves.toBe(false);
  });

  it.each(['production', 'development', 'test'])(
    'fails closed when ADMIN_PASSWORD is missing in %s',
    async (nodeEnv) => {
      setNodeEnv(nodeEnv);
      delete process.env.ADMIN_PASSWORD;

      expect(getAdminPassword()).toBeNull();
      await expect(checkPassword('test-password-123')).resolves.toBe(false);
    }
  );

  it.each(['production', 'development', 'test'])(
    'fails closed when ADMIN_PASSWORD is empty or shorter than 8 characters in %s',
    async (nodeEnv) => {
      setNodeEnv(nodeEnv);

      for (const value of ['', '   ', '1234567']) {
        process.env.ADMIN_PASSWORD = value;
        expect(getAdminPassword()).toBeNull();
        await expect(checkPassword('1234567')).resolves.toBe(false);
      }
    }
  );

  it('has no development fallback password when ADMIN_PASSWORD is unset', async () => {
    setNodeEnv('development');
    delete process.env.ADMIN_PASSWORD;

    expect(getAdminPassword()).toBeNull();
    await expect(checkPassword('not-the-configured-password')).resolves.toBe(false);
  });

  it('contains no shared fallback credential constants', () => {
    const source = readFileSync(new URL('./auth.ts', import.meta.url), 'utf8');

    expect(source).not.toMatch(/DEV_PASSWORD|DEV_SECRET/);
    expect(source).not.toMatch(/NODE_ENV\s*!==\s*['"]production['"]/);
  });

  it.each(['production', 'development'])(
    'fails closed when ADMIN_SESSION_SECRET is missing or too short in %s',
    async (nodeEnv) => {
      setNodeEnv(nodeEnv);

      for (const value of [undefined, '', '   ', 'too-short']) {
        if (value === undefined) delete process.env.ADMIN_SESSION_SECRET;
        else process.env.ADMIN_SESSION_SECRET = value;

        await expect(createSessionToken()).resolves.toBeNull();
        await expect(verifySessionToken('not-a-token')).resolves.toBe(false);
      }
    }
  );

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
