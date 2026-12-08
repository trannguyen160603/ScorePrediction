import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  AuthRepository,
  LifecycleRepository,
  StatisticsRepository,
  ReportRepository,
  ServiceError,
  type MutationContext,
} from '@scoreprediction/db';
import {
  idSchema,
  mutationKeySchema,
  resultInputSchema,
  settlementInputSchema,
  reopenInputSchema,
  reportInputSchema,
  oddsImportInputSchema,
  statisticsQuerySchema,
  settlementPreviewResponseSchema,
  statisticsResponseSchema,
} from '@scoreprediction/contracts';
import { createGuards, requireIdentity } from '../auth/guards.js';
export function registerLifecycleRoutes(
  app: FastifyInstance,
  auth: AuthRepository,
  lifecycle: LifecycleRepository,
  stats: StatisticsRepository,
  reports: ReportRepository,
) {
  const g = createGuards(auth),
    read = { preHandler: [g.authenticate, g.workspace()] },
    write = { preHandler: [g.authenticate, g.workspace('editSensitive')] };
  const prefix = '/v1/workspaces/:workspaceId';
  const context = (r: FastifyRequest) => {
    const p = r.params as { workspaceId: string; id?: string };
    return {
      actor: requireIdentity(r).adminId,
      w: idSchema.parse(p.workspaceId),
      id: p.id ? idSchema.parse(p.id) : '',
    };
  };
  const mutation = (
    r: FastifyRequest,
    operation: string,
    body: unknown,
  ): MutationContext => {
    const x = context(r);
    return {
      actorId: x.actor,
      workspaceId: x.w,
      key: mutationKeySchema.parse(r.headers['idempotency-key']),
      operation,
      body,
      target: x.id,
    };
  };
  app.post(prefix + '/matches/:id/settlement-preview', read, async (r) => {
    const x = context(r);
    return settlementPreviewResponseSchema.parse(
      await lifecycle.preview(
        x.actor,
        x.w,
        x.id,
        resultInputSchema.parse(r.body),
      ),
    );
  });
  app.post(prefix + '/matches/:id/settle', write, (r) =>
    lifecycle.settle(
      mutation(r, 'match.settle', settlementInputSchema.parse(r.body)),
      context(r).id,
    ),
  );
  app.post(prefix + '/matches/:id/reopen', write, (r) =>
    lifecycle.reopen(
      mutation(r, 'match.reopen', reopenInputSchema.parse(r.body)),
      context(r).id,
    ),
  );
  app.post(prefix + '/matches/:id/score-odds/import', write, (r) =>
    lifecycle.importOdds(
      mutation(r, 'odd.import', oddsImportInputSchema.parse(r.body)),
      context(r).id,
    ),
  );
  app.get(prefix + '/dashboard', read, async (r) => {
    const x = context(r);
    return statisticsResponseSchema.parse(
      await stats.dashboard(x.actor, x.w, statisticsQuerySchema.parse(r.query)),
    );
  });
  app.get(prefix + '/leaderboard', read, async (r) => {
    const x = context(r);
    const d = await stats.dashboard(
      x.actor,
      x.w,
      statisticsQuerySchema.parse(r.query),
    );
    return {
      timezone: d.timezone,
      from: d.from,
      to: d.to,
      items: d.leaderboard,
    };
  });
  app.post(prefix + '/reports/daily', write, (r) =>
    reports.request(
      mutation(r, 'report.daily', reportInputSchema.parse(r.body)),
    ),
  );
  app.get(prefix + '/reports', read, (r) => {
    const x = context(r);
    return reports.list(x.actor, x.w);
  });
  app.get(prefix + '/reports/:id/download', read, async (r, reply) => {
    const x = context(r);
    const query = r.query as { format?: string };
    if (query.format && query.format !== 'csv')
      throw new ServiceError(400, 'INVALID_REQUEST');
    const f = await reports.download(
      x.actor,
      x.w,
      x.id,
      query.format === 'csv',
    );
    return reply
      .header('Content-Type', f.contentType)
      .header('Content-Disposition', `attachment; filename="${f.filename}"`)
      .send(f.data);
  });
}
