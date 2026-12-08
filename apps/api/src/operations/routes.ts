import type { FastifyInstance, FastifyRequest } from 'fastify';
import { AuthRepository, OperationsRepository } from '@scoreprediction/db';
import {
  updateFixtureInputSchema,
  idSchema,
  mutationKeySchema,
  followInputSchema,
  bettingInputSchema,
  templateInputSchema,
  versionInputSchema,
  fixtureQuerySchema,
  searchQuerySchema,
  syncRequestSchema,
  createLeagueInputSchema,
  updateLeagueInputSchema,
  createMatchInputSchema,
  createPlayerInputSchema,
  updatePlayerInputSchema,
  createScoreOddInputSchema,
  updateScoreOddInputSchema,
  createBetEntryInputSchema,
  updateBetEntryInputSchema,
} from '@scoreprediction/contracts';
import type { ZodType } from 'zod';
import { createGuards, requireIdentity } from '../auth/guards.js';

export function registerOperationsRoutes(
  app: FastifyInstance,
  authRepository: AuthRepository,
  repository: OperationsRepository,
) {
  const guards = createGuards(authRepository);
  const read = { preHandler: [guards.authenticate, guards.workspace()] };
  const write = {
    preHandler: [guards.authenticate, guards.workspace('editSensitive')],
  };
  const prefix = '/v1/workspaces/:workspaceId';
  const ids = (r: FastifyRequest) => {
    const p = r.params as {
      workspaceId: string;
      id?: string;
      matchId?: string;
    };
    return {
      actor: requireIdentity(r).adminId,
      workspace: idSchema.parse(p.workspaceId),
      id: p.id ? idSchema.parse(p.id) : undefined,
      parent: p.matchId ? idSchema.parse(p.matchId) : undefined,
    };
  };
  app.get(`${prefix}/leagues`, read, (r) => {
    const x = ids(r);
    return repository.leagues(x.actor, x.workspace);
  });
  app.get(`${prefix}/teams`, read, (r) => {
    const x = ids(r);
    return repository.teams(
      x.actor,
      x.workspace,
      searchQuerySchema.parse(r.query).q,
    );
  });
  app.get(`${prefix}/matches`, read, (r) => {
    const x = ids(r);
    return repository.fixtures(
      x.actor,
      x.workspace,
      fixtureQuerySchema.parse(r.query),
    );
  });
  app.get(`${prefix}/matches/:id`, read, (r) => {
    const x = ids(r);
    return repository.detail(x.actor, x.workspace, x.id!);
  });
  app.get(`${prefix}/matches/:id/score-odds`, read, async (r) => {
    const x = ids(r);
    return (await repository.detail(x.actor, x.workspace, x.id!)).odds;
  });
  app.get(`${prefix}/players`, read, (r) => {
    const x = ids(r);
    return repository.players(
      x.actor,
      x.workspace,
      searchQuerySchema.parse(r.query).q,
    );
  });
  app.get(`${prefix}/sync/status`, read, (r) => {
    const x = ids(r);
    return repository.syncStatus(x.actor, x.workspace);
  });
  const route = (
    method: 'POST' | 'PATCH' | 'DELETE',
    path: string,
    operation: string,
    schema: ZodType,
  ) =>
    app.route({
      method,
      url: prefix + path,
      ...write,
      handler: (r) => {
        const x = ids(r);
        return repository.perform(
          {
            actorId: x.actor,
            workspaceId: x.workspace,
            key: mutationKeySchema.parse(r.headers['idempotency-key']),
            operation,
            body: schema.parse(r.body),
          },
          operation,
          x.id,
          x.parent,
        );
      },
    });
  route('POST', '/leagues', 'league.create', createLeagueInputSchema);
  route('PATCH', '/leagues/:id', 'league.update', updateLeagueInputSchema);
  route('POST', '/leagues/:id/follow', 'league.follow', followInputSchema);
  route('POST', '/matches', 'match.create', createMatchInputSchema);
  route('PATCH', '/matches/:id', 'match.update', updateFixtureInputSchema);
  route('POST', '/matches/:id/follow', 'match.follow', followInputSchema);
  route(
    'PATCH',
    '/matches/:id/betting-status',
    'match.betting',
    bettingInputSchema,
  );
  route(
    'POST',
    '/matches/:matchId/score-odds/template',
    'odd.template',
    templateInputSchema,
  );
  route(
    'POST',
    '/matches/:matchId/score-odds',
    'odd.create',
    createScoreOddInputSchema,
  );
  route('PATCH', '/score-odds/:id', 'odd.update', updateScoreOddInputSchema);
  route('POST', '/players', 'player.create', createPlayerInputSchema);
  route('PATCH', '/players/:id', 'player.update', updatePlayerInputSchema);
  route(
    'POST',
    '/matches/:matchId/bets',
    'bet.create',
    createBetEntryInputSchema,
  );
  route('PATCH', '/bets/:id', 'bet.update', updateBetEntryInputSchema);
  route('DELETE', '/bets/:id', 'bet.delete', versionInputSchema);
  route('POST', '/sync', 'sync.request', syncRequestSchema);
}
