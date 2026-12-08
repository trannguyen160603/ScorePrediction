import { expect, it } from 'vitest';
import { apiErrorResponseSchema } from '@scoreprediction/contracts';
import { buildApp } from '../src/app.js';

it('returns the same machine-readable errors regardless of Accept-Language', async () => {
  const app = buildApp();
  try {
    for (const locale of ['vi-VN', 'en-US']) {
      const headers = { 'accept-language': locale };
      const denied = await app.inject({ url: '/v1/me', headers });
      expect(denied.statusCode).toBe(401);
      expect(apiErrorResponseSchema.parse(denied.json())).toEqual({
        code: 'UNAUTHENTICATED',
      });
      const invalid = await app.inject({
        method: 'POST',
        url: '/v1/auth/login',
        headers,
        payload: {},
      });
      expect(invalid.statusCode).toBe(400);
      expect(apiErrorResponseSchema.parse(invalid.json())).toEqual({
        code: 'INVALID_REQUEST',
      });
      const missing = await app.inject({ url: '/not-an-endpoint', headers });
      expect(missing.statusCode).toBe(404);
      expect(apiErrorResponseSchema.parse(missing.json())).toEqual({
        code: 'NOT_FOUND',
      });
    }
  } finally {
    await app.close();
  }
});
