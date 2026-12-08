import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@scoreprediction/contracts';
import { buildApp } from '../src/app.js';

describe('API skeleton', () => {
  it('serves the health contract without a database', async () => {
    const app = buildApp();
    try {
      const response = await app.inject({ method: 'GET', url: '/health' });
      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('application/json');
      expect(healthResponseSchema.parse(response.json())).toEqual({
        status: 'ok',
        service: 'api',
      });
      expect((await app.inject('/v1/matches')).statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });
});
