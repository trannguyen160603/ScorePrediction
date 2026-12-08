import { type PrismaClient, Prisma } from '@prisma/client';
import {
  localDate,
  periodRange,
  statistics,
  type StatisticBet,
} from '@scoreprediction/domain';
import { statisticsQuerySchema } from '@scoreprediction/contracts';
import { authorize } from './operations-repository.js';
import { ServiceError } from './repository.js';
export async function statisticsDataset(
  tx: Prisma.TransactionClient,
  w: string,
  query: {
    period: 'day' | 'week' | 'month' | 'all';
    date?: string | undefined;
    leagueId?: string | undefined;
  },
) {
  const workspace = await tx.workspace.findFirst({
    where: { id: w, deletedAt: null },
  });
  if (!workspace) throw new ServiceError(404, 'NOT_FOUND');
  const date = query.date ?? localDate(new Date(), workspace.timezone);
  const range = periodRange(query.period, date, workspace.timezone);
  const matches = await tx.match.findMany({
    where: {
      workspaceId: w,
      deletedAt: null,
      ...(range.from ? { matchDate: { gte: range.from, lt: range.to! } } : {}),
      ...(query.leagueId ? { leagueId: query.leagueId } : {}),
    },
    include: {
      bets: {
        where: { deletedAt: null },
        include: { player: true },
        orderBy: { id: 'asc' },
      },
      scoreOdds: { where: { deletedAt: null }, orderBy: { id: 'asc' } },
      league: true,
    },
    orderBy: [{ matchDate: 'asc' }, { id: 'asc' }],
  });
  const bets: StatisticBet[] = matches.flatMap((m) =>
    m.bets.map((b) => ({ ...b, playerName: b.player.name })),
  );
  const syncErrors = await tx.syncJob.findMany({
    where: {
      workspaceId: w,
      status: { in: ['failed', 'deadLetter'] },
      type: { not: 'dailyReport' },
      ...(range.from ? { updatedAt: { gte: range.from, lt: range.to! } } : {}),
    },
    orderBy: { id: 'asc' },
  });
  return { workspace, date, range, matches, bets, syncErrors };
}
export class StatisticsRepository {
  constructor(private readonly db: PrismaClient) {}
  async dashboard(actor: string, w: string, query: unknown) {
    const input = statisticsQuerySchema.parse(query);
    return this.db.$transaction(
      async (tx) => {
        await authorize(tx, actor, w);
        const d = await statisticsDataset(tx, w, input);
        return {
          ...statistics(
            d.matches.length,
            d.bets,
            input.minimumMatches,
            input.metric,
          ),
          timezone: d.workspace.timezone,
          date: d.date,
          period: input.period,
          from: d.range.from?.toISOString() ?? null,
          to: d.range.to?.toISOString() ?? null,
          syncErrors: d.syncErrors.map((j) => ({
            id: j.id,
            code: j.lastErrorCode,
            type: j.type,
            updatedAt: j.updatedAt.toISOString(),
          })),
          lastSyncAt: d.matches.reduce<string | null>(
            (s, m) =>
              m.lastSyncAt && (!s || m.lastSyncAt.toISOString() > s)
                ? m.lastSyncAt.toISOString()
                : s,
            null,
          ),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
