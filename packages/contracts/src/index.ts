import { z } from 'zod';

export const healthResponseSchema = z.strictObject({
  status: z.literal('ok'),
  service: z.literal('api'),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
export * from './auth.js';
export * from './errors.js';
export * from '../locales/index.js';
export * from './domain.js';
export * from './operations.js';
export * from './lifecycle.js';
