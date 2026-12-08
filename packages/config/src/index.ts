import { z } from 'zod';

const apiConfigSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  API_HOST: z.string().min(1).default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
});

export function readApiConfig(env: Record<string, string | undefined>) {
  return apiConfigSchema.parse(env);
}

export function readDatabaseConfig(env: Record<string, string | undefined>) {
  return z
    .object({
      DATABASE_URL: z
        .url()
        .refine((value) =>
          ['postgres:', 'postgresql:'].includes(new URL(value).protocol),
        ),
    })
    .parse(env);
}
