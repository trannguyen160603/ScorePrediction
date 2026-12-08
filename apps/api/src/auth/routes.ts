import type { FastifyInstance } from 'fastify';
import { AuthRepository } from '@scoreprediction/db';
import {
  acceptInviteSchema,
  authResponseSchema,
  changeRoleSchema,
  idSchema,
  inviteSchema,
  loginSchema,
  refreshSchema,
  workspaceSchema,
} from '@scoreprediction/contracts';
import { createGuards, requireIdentity } from './guards.js';

export function registerAuthRoutes(
  app: FastifyInstance,
  repository: AuthRepository,
) {
  app.decorateRequest('identity', null);
  const guards = createGuards(repository);
  const auth = { preHandler: guards.authenticate };
  const scoped = { preHandler: [guards.authenticate, guards.workspace()] };
  const owner = {
    preHandler: [guards.authenticate, guards.workspace('manageMembers')],
  };
  const workspaceId = (params: unknown) =>
    idSchema.parse((params as { workspaceId: string }).workspaceId);
  const limited = {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  };
  app.addHook('onSend', async (request, reply) => {
    if (request.url !== '/health') reply.header('Cache-Control', 'no-store');
  });
  app.post('/v1/auth/login', limited, async (request) => {
    const input = loginSchema.parse(request.body);
    return authResponseSchema.parse(
      await repository.login(input.email, input.password),
    );
  });
  app.post('/v1/auth/refresh', limited, async (request) =>
    authResponseSchema.parse(
      await repository.refresh(refreshSchema.parse(request.body).refreshToken),
    ),
  );
  app.post('/v1/auth/logout', auth, async (request, reply) => {
    const identity = requireIdentity(request);
    await repository.revoke(identity, identity.sessionId);
    return reply.code(204).send();
  });
  app.get('/v1/auth/sessions', auth, async (request) =>
    repository.sessions(requireIdentity(request).adminId),
  );
  app.delete('/v1/auth/sessions/:sessionId', auth, async (request, reply) => {
    await repository.revoke(
      requireIdentity(request),
      idSchema.parse((request.params as { sessionId: string }).sessionId),
    );
    return reply.code(204).send();
  });
  app.get('/v1/me', auth, async (request) => ({
    admin: await repository.me(requireIdentity(request).adminId),
    workspaces: await repository.workspaces(requireIdentity(request).adminId),
  }));
  app.get('/v1/workspaces', auth, async (request) =>
    repository.workspaces(requireIdentity(request).adminId),
  );
  app.post('/v1/workspaces', auth, async (request, reply) =>
    reply
      .code(201)
      .send(
        await repository.createWorkspace(
          requireIdentity(request).adminId,
          workspaceSchema.parse(request.body).name,
          workspaceSchema.parse(request.body).timezone,
        ),
      ),
  );
  app.get('/v1/workspaces/:workspaceId', scoped, async (request) =>
    repository.workspace(
      requireIdentity(request).adminId,
      workspaceId(request.params),
    ),
  );
  app.get('/v1/workspaces/:workspaceId/admins', scoped, async (request) =>
    repository.admins(
      requireIdentity(request).adminId,
      workspaceId(request.params),
    ),
  );
  app.post(
    '/v1/workspaces/:workspaceId/invitations',
    owner,
    async (request, reply) => {
      const input = inviteSchema.parse(request.body);
      return reply
        .code(201)
        .send(
          await repository.invite(
            requireIdentity(request).adminId,
            workspaceId(request.params),
            input.email,
            input.role,
          ),
        );
    },
  );
  app.post('/v1/invitations/accept', limited, async (request) => {
    const input = acceptInviteSchema.parse(request.body);
    return authResponseSchema.parse(
      await repository.accept(input.token, input.password, input.displayName),
    );
  });
  app.patch(
    '/v1/workspaces/:workspaceId/admins/:adminId/role',
    owner,
    async (request) => {
      const input = changeRoleSchema.parse(request.body);
      return repository.changeRole(
        requireIdentity(request).adminId,
        workspaceId(request.params),
        idSchema.parse((request.params as { adminId: string }).adminId),
        input.role,
        input.expectedVersion,
      );
    },
  );
}
