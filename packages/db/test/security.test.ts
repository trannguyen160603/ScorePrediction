import { expect, it } from 'vitest';
import {
  hashPassword,
  newToken,
  tokenHash,
  verifyPassword,
} from '../src/security.js';

it('salts password hashes and rejects incorrect passwords', async () => {
  const password = 'A-long-test-password';
  const first = await hashPassword(password),
    second = await hashPassword(password);
  expect(first).not.toBe(second);
  expect(first).not.toContain(password);
  expect(await verifyPassword(password, first)).toBe(true);
  expect(await verifyPassword('wrong', first)).toBe(false);
  expect(await verifyPassword(password, 'malformed')).toBe(false);
}, 15000);
it('creates high entropy opaque tokens and deterministic digests', () => {
  const first = newToken();
  expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(first).not.toBe(newToken());
  expect(tokenHash(first)).toHaveLength(64);
  expect(tokenHash(first)).not.toBe(first);
});
