import rateLimit from '@fastify/rate-limit';
import { ZodError } from 'zod';
import {
  AuthRepository,
  OperationsRepository,
  LifecycleRepository,
  StatisticsRepository,
  ReportRepository,
  Prisma,
  PrismaClient,
  ServiceError,
} from '@scoreprediction/db';
import { registerLifecycleRoutes } from './operations/lifecycle-routes.js';
import { registerOperationsRoutes } from './operations/routes.js';
import { registerAuthRoutes } from './auth/routes.js';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { healthResponseSchema } from '@scoreprediction/contracts';

export function buildApp(
  options: FastifyServerOptions = {},
  repository?: AuthRepository,
  operations?: OperationsRepository,
  database?: PrismaClient,
) {
  const app = Fastify(options);
  app.get(
    '/health',
    {
      schema: {
        response: {
          200: {
            type: 'object',
            required: ['status', 'service'],
            additionalProperties: false,
            properties: {
              status: { type: 'string', const: 'ok' },
              service: { type: 'string', const: 'api' },
            },
          },
        },
      },
    },
    async () => healthResponseSchema.parse({ status: 'ok', service: 'api' }),
  );
  app.setNotFoundHandler((_, reply) =>
    reply.code(404).send({ code: 'NOT_FOUND' }),
  );
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ServiceError)
      return reply.code(error.status).send({
        code: error.code,
        ...(error.details ? { details: error.details } : {}),
      });
    if (error instanceof ZodError)
      return reply.code(400).send({ code: 'INVALID_REQUEST' });
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    )
      return reply.code(409).send({ code: 'CONFLICT' });
    if (
      typeof error === 'object' &&
      error !== null &&
      'statusCode' in error &&
      typeof error.statusCode === 'number' &&
      error.statusCode >= 400 &&
      error.statusCode < 500
    )
      return reply.code(error.statusCode).send({
        code: error.statusCode === 429 ? 'RATE_LIMITED' : 'INVALID_REQUEST',
      });
    request.log.error({ code: 'INTERNAL_ERROR' }, 'Request failed');
    return reply.code(500).send({ code: 'INTERNAL_ERROR' });
  });
  const db = database ?? (repository ? null : new PrismaClient());
  app.register(async (scope) => {
    await scope.register(rateLimit, { global: false });
    const authRepository = repository ?? new AuthRepository(db!);
    registerAuthRoutes(scope, authRepository);
    if (db)
      registerLifecycleRoutes(
        scope,
        authRepository,
        new LifecycleRepository(db),
        new StatisticsRepository(db),
        new ReportRepository(db),
      );
    if (db || operations)
      registerOperationsRoutes(
        scope,
        authRepository,
        operations ?? new OperationsRepository(db!),
      );
  });
  if (db)
    app.addHook('onClose', async () => {
      await db.$disconnect();
    });
  return app;
}
