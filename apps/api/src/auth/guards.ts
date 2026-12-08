import type { FastifyRequest } from 'fastify';
import {
  AuthRepository,
  ServiceError,
  type Identity,
} from '@scoreprediction/db';
import { idSchema } from '@scoreprediction/contracts';
import type { Permission } from '@scoreprediction/domain';

declare module 'fastify' {
  interface FastifyRequest {
    identity: Identity | null;
  }
}
export function requireIdentity(request: FastifyRequest): Identity {
  if (!request.identity) throw new ServiceError(401, 'UNAUTHENTICATED');
  return request.identity;
}
export function createGuards(repository: AuthRepository) {
  const authenticate = async (request: FastifyRequest) => {
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(
      request.headers.authorization ?? '',
    );
    if (!match) throw new ServiceError(401, 'UNAUTHENTICATED');
    request.identity = await repository.authenticate(match[1]!);
  };
  const workspace =
    (permission?: Permission) => async (request: FastifyRequest) => {
      const identity = requireIdentity(request);
      const workspaceId = idSchema.parse(
        (request.params as { workspaceId: string }).workspaceId,
      );
      await repository.requireMembership(
        identity.adminId,
        workspaceId,
        permission,
      );
    };
  return { authenticate, workspace };
}
