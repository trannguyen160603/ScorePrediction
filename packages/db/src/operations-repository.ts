import { createHash } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import {
  updateFixtureInputSchema,
  type FixtureQuery,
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
import { ServiceError } from './repository.js';
import {
  leagueToDTO,
  matchToDTO,
  scoreOddToDTO,
  playerToDTO,
  betEntryToDTO,
  teamToDTO,
  syncJobToDTO,
} from './domain-mappers.js';

type Tx = Prisma.TransactionClient;
export interface MutationContext {
  actorId: string;
  workspaceId: string;
  key: string;
  operation: string;
  body: unknown;
  target?: string;
}
export async function serialTransaction<T>(
  db: PrismaClient,
  work: (tx: Tx) => Promise<T>,
): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await db.$transaction(work, {
        isolationLevel: 'Serializable',
        timeout: 20_000,
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2002'].includes(e.code) &&
        i < 4
      )
        continue;
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      )
        throw new ServiceError(409, 'CONFLICT');
      throw e;
    }
  }
}
export async function authorize(
  tx: Tx,
  actorId: string,
  workspaceId: string,
  write = false,
) {
  const member = await tx.membership.findFirst({
    where: {
      workspaceId,
      adminId: actorId,
      deletedAt: null,
      workspace: { deletedAt: null },
      admin: { deletedAt: null },
    },
  });
  if (!member) throw new ServiceError(404, 'NOT_FOUND');
  if (write && member.role === 'viewer')
    throw new ServiceError(403, 'FORBIDDEN');
}
function defined<T extends object>(
  input: T,
): { [K in keyof T]: Exclude<T[K], undefined> } {
  return Object.fromEntries(
    Object.entries(input).filter(([, v]) => v !== undefined),
  ) as { [K in keyof T]: Exclude<T[K], undefined> };
}
const json = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
function checkVersion(
  current: { version: number },
  submitted: { expectedVersion: number },
) {
  if (current.version !== submitted.expectedVersion)
    throw new ServiceError(409, 'VERSION_CONFLICT', { current, submitted });
}
export const MAX_MULTIPLIER = 100_000_000n; // scaled by 100, maximum 1,000,000x
function multiplier(value: string) {
  if (BigInt(value) > MAX_MULTIPLIER)
    throw new ServiceError(400, 'INVALID_REQUEST');
  return BigInt(value);
}
export class OperationsRepository {
  constructor(private readonly db: PrismaClient) {}
  private read<T>(
    actor: string,
    workspace: string,
    work: (tx: Tx) => Promise<T>,
  ) {
    return this.db.$transaction(async (tx) => {
      await authorize(tx, actor, workspace);
      return work(tx);
    });
  }
  async mutate(context: MutationContext, work: (tx: Tx) => Promise<unknown>) {
    return serialTransaction(this.db, async (tx) => {
      const { actorId, workspaceId, key, operation, body } = context;
      await authorize(tx, actorId, workspaceId, true);
      const fingerprint = createHash('sha256')
        .update(
          JSON.stringify({ actorId, operation, body, target: context.target }),
        )
        .digest('hex');
      const receipt = await tx.mutationReceipt.findUnique({
        where: { workspaceId_key: { workspaceId, key } },
      });
      if (receipt) {
        if (receipt.fingerprint !== fingerprint)
          throw new ServiceError(409, 'CONFLICT');
        return receipt.response;
      }
      const response = json(await work(tx));
      await tx.mutationReceipt.create({
        data: { workspaceId, actorId, key, fingerprint, response },
      });
      await tx.auditEvent.create({
        data: {
          workspaceId,
          actorId,
          updatedByAdminId: actorId,
          action: operation,
          entityType: operation.split('.')[0]!,
          summary: operation,
          after: json({ request: body, response }),
        },
      });
      return response;
    });
  }
  leagues(actor: string, workspace: string) {
    return this.read(actor, workspace, async (tx) =>
      (
        await tx.league.findMany({
          where: { workspaceId: workspace, deletedAt: null },
          orderBy: { name: 'asc' },
        })
      ).map(leagueToDTO),
    );
  }
  teams(actor: string, workspace: string, q: string) {
    return this.read(actor, workspace, async (tx) =>
      (
        await tx.team.findMany({
          where: {
            workspaceId: workspace,
            deletedAt: null,
            name: { contains: q, mode: 'insensitive' },
          },
          take: 100,
          orderBy: { name: 'asc' },
        })
      ).map(teamToDTO),
    );
  }
  fixtures(actor: string, workspace: string, query: FixtureQuery) {
    return this.read(actor, workspace, async (tx) => {
      const rows = await tx.match.findMany({
        where: {
          workspaceId: workspace,
          deletedAt: null,
          ...(query.from || query.to
            ? {
                matchDate: {
                  ...(query.from ? { gte: new Date(query.from) } : {}),
                  ...(query.to ? { lt: new Date(query.to) } : {}),
                },
              }
            : {}),
          ...(query.status ? { matchStatus: query.status } : {}),
          ...(query.leagueId ? { leagueId: query.leagueId } : {}),
          ...(query.followed === 'true'
            ? { OR: [{ isFollowed: true }, { league: { isFollowed: true } }] }
            : {}),
          ...(query.q
            ? {
                AND: [
                  {
                    OR: [
                      { homeTeam: { contains: query.q, mode: 'insensitive' } },
                      { awayTeam: { contains: query.q, mode: 'insensitive' } },
                      {
                        league: {
                          name: { contains: query.q, mode: 'insensitive' },
                        },
                      },
                    ],
                  },
                ],
              }
            : {}),
        },
        orderBy: [{ matchDate: 'asc' }, { id: 'asc' }],
        take: query.limit + 1,
        ...(query.cursor
          ? {
              cursor: {
                workspaceId_id: { workspaceId: workspace, id: query.cursor },
              },
              skip: 1,
            }
          : {}),
      });
      const more = rows.length > query.limit;
      const page = rows.slice(0, query.limit);
      return {
        items: page.map(matchToDTO),
        followedMatchIds: page.filter((x) => x.isFollowed).map((x) => x.id),
        nextCursor: more ? page.at(-1)!.id : null,
      };
    });
  }
  detail(actor: string, workspace: string, id: string) {
    return this.read(actor, workspace, async (tx) => {
      const match = await this.match(tx, workspace, id);
      const odds = await tx.scoreOdd.findMany({
        where: { workspaceId: workspace, matchId: id, deletedAt: null },
        orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
      });
      const bets = await tx.betEntry.findMany({
        where: { workspaceId: workspace, matchId: id, deletedAt: null },
        orderBy: { createdAt: 'desc' },
      });
      const players = await tx.player.findMany({
        where: {
          workspaceId: workspace,
          bets: { some: { matchId: id, deletedAt: null } },
        },
        orderBy: { name: 'asc' },
      });
      return {
        oddsRevision: createHash('sha256')
          .update(
            JSON.stringify(
              [...odds]
                .sort((a, b) => a.id.localeCompare(b.id))
                .map((x) => [x.id, x.version]),
            ),
          )
          .digest('hex'),
        match: matchToDTO(match),
        odds: odds.map(scoreOddToDTO),
        bets: bets.map(betEntryToDTO),
        players: players.map(playerToDTO),
        isFollowed: match.isFollowed,
        sync: {
          status: match.syncStatus,
          lastSyncAt: match.lastSyncAt?.toISOString() ?? null,
          errorCode: match.syncErrorCode,
          stale:
            !match.providerLastUpdatedAt ||
            Date.now() - match.providerLastUpdatedAt.getTime() > 900_000,
          regulationTimeComplete: match.regulationTimeComplete,
        },
      };
    });
  }
  players(actor: string, workspace: string, q: string) {
    const normalized = q
      .normalize('NFKD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/đ/gu, 'd')
      .trim();
    return this.read(actor, workspace, async (tx) =>
      (
        await tx.player.findMany({
          where: {
            workspaceId: workspace,
            deletedAt: null,
            isArchived: false,
            normalizedName: { contains: normalized },
          },
          take: 100,
          orderBy: { normalizedName: 'asc' },
        })
      ).map(playerToDTO),
    );
  }
  syncStatus(actor: string, workspace: string) {
    return this.read(actor, workspace, async (tx) => ({
      provider: {
        id: process.env.FOOTBALL_PROVIDER ?? 'mock',
        keyConfigured:
          (process.env.FOOTBALL_PROVIDER ?? 'mock') !== 'football-data' ||
          Boolean(process.env.FOOTBALL_DATA_API_KEY?.trim()),
        delayed: process.env.FOOTBALL_PROVIDER === 'football-data',
      },
      jobs: (
        await tx.syncJob.findMany({
          where: { workspaceId: workspace },
          orderBy: { updatedAt: 'desc' },
          take: 30,
        })
      ).map(syncJobToDTO),
    }));
  }
  private async match(tx: Tx, workspaceId: string, id: string) {
    const row = await tx.match.findFirst({
      where: { workspaceId, id, deletedAt: null },
    });
    if (!row) throw new ServiceError(404, 'NOT_FOUND');
    return row;
  }
  private async editable(tx: Tx, workspace: string, id: string, bets = false) {
    const match = await this.match(tx, workspace, id);
    if (
      (bets && match.bettingStatus !== 'open') ||
      match.bettingStatus === 'settled'
    )
      throw new ServiceError(409, 'BETTING_CLOSED');
    return match;
  }
  async perform(
    c: MutationContext,
    entity: string,
    id?: string,
    parent?: string,
  ) {
    const { workspaceId: w, actorId: a } = c;
    const authors = {
      workspaceId: w,
      createdByAdminId: a,
      updatedByAdminId: a,
    };
    const change = { version: { increment: 1 }, updatedByAdminId: a };
    return this.mutate(
      { ...c, target: `${id ?? ''}:${parent ?? ''}` },
      async (tx) => {
        switch (entity) {
          case 'league.create':
            return leagueToDTO(
              await tx.league.create({
                data: { ...createLeagueInputSchema.parse(c.body), ...authors },
              }),
            );
          case 'league.update': {
            const { expectedVersion, ...data } = updateLeagueInputSchema.parse(
              c.body,
            );
            const row = await tx.league.findFirst({
              where: { workspaceId: w, id: id!, deletedAt: null },
            });
            if (!row) throw new ServiceError(404, 'NOT_FOUND');
            checkVersion(leagueToDTO(row), { expectedVersion });
            return leagueToDTO(
              await tx.league.update({
                where: { workspaceId_id: { workspaceId: w, id: id! } },
                data: { ...defined(data), ...change },
              }),
            );
          }
          case 'league.follow': {
            const input = c.body as {
              expectedVersion: number;
              isFollowed: boolean;
            };
            const row = await tx.league.findFirst({
              where: { workspaceId: w, id: id!, deletedAt: null },
            });
            if (!row) throw new ServiceError(404, 'NOT_FOUND');
            checkVersion(leagueToDTO(row), input);
            return leagueToDTO(
              await tx.league.update({
                where: { workspaceId_id: { workspaceId: w, id: id! } },
                data: { isFollowed: input.isFollowed, ...change },
              }),
            );
          }
          case 'match.create':
            return matchToDTO(
              await tx.match.create({
                data: {
                  ...createMatchInputSchema.parse(c.body),
                  ...authors,
                  matchDate: new Date(
                    createMatchInputSchema.parse(c.body).matchDate,
                  ),
                },
              }),
            );
          case 'match.update': {
            const input = updateFixtureInputSchema.parse(c.body);
            const row = await this.editable(tx, w, id!);
            checkVersion(matchToDTO(row), input);
            if (row.provider !== null) throw new ServiceError(403, 'FORBIDDEN');
            if (
              input.leagueId &&
              !(await tx.league.findFirst({
                where: { workspaceId: w, id: input.leagueId, deletedAt: null },
              }))
            )
              throw new ServiceError(404, 'NOT_FOUND');
            return matchToDTO(
              await tx.match.update({
                where: { id: id! },
                data: {
                  leagueId: input.leagueId,
                  homeTeam: input.homeTeam,
                  awayTeam: input.awayTeam,
                  matchDate: new Date(input.matchDate),
                  ...change,
                },
              }),
            );
          }
          case 'match.follow': {
            const input = c.body as {
              expectedVersion: number;
              isFollowed: boolean;
            };
            const row = await this.match(tx, w, id!);
            checkVersion(matchToDTO(row), input);
            return matchToDTO(
              await tx.match.update({
                where: { id: id! },
                data: { isFollowed: input.isFollowed, ...change },
              }),
            );
          }
          case 'match.betting': {
            const input = c.body as {
              expectedVersion: number;
              bettingStatus: 'open' | 'locked';
            };
            const row = await this.editable(tx, w, id!);
            checkVersion(matchToDTO(row), input);
            if (input.bettingStatus === 'open') {
              if (row.matchStatus !== 'upcoming')
                throw new ServiceError(409, 'BETTING_CLOSED');
              if (
                !(await tx.scoreOdd.count({
                  where: {
                    workspaceId: w,
                    matchId: id!,
                    isActive: true,
                    deletedAt: null,
                  },
                }))
              )
                throw new ServiceError(400, 'ODDS_REQUIRED');
            }
            return matchToDTO(
              await tx.match.update({
                where: { id: id! },
                data: { bettingStatus: input.bettingStatus, ...change },
              }),
            );
          }
          case 'odd.template': {
            const input = c.body as {
              expectedVersion: number;
              multiplier: string;
            };
            const row = await this.editable(tx, w, parent!);
            checkVersion(matchToDTO(row), input);
            const value = multiplier(input.multiplier);
            const existing = await tx.scoreOdd.findMany({
              where: { workspaceId: w, matchId: parent! },
            });
            for (let home = 0; home <= 4; home++)
              for (let away = 0; away <= 4; away++) {
                if (
                  existing.some(
                    (x) =>
                      !x.isOtherScore &&
                      x.homeScore === home &&
                      x.awayScore === away,
                  )
                )
                  continue;
                await tx.scoreOdd.create({
                  data: {
                    ...authors,
                    matchId: parent!,
                    homeScore: home,
                    awayScore: away,
                    multiplier: value,
                    source: 'template',
                    displayOrder: home * 5 + away,
                  },
                });
              }
            if (!existing.some((x) => x.isOtherScore))
              await tx.scoreOdd.create({
                data: {
                  ...authors,
                  matchId: parent!,
                  isOtherScore: true,
                  multiplier: value,
                  source: 'template',
                  displayOrder: 25,
                },
              });
            await tx.match.update({ where: { id: parent! }, data: change });
            return { ok: true };
          }
          case 'odd.create': {
            await this.editable(tx, w, parent!);
            const input = createScoreOddInputSchema.parse(c.body);
            const scaled = multiplier(input.multiplier);
            if (
              await tx.scoreOdd.findFirst({
                where: {
                  workspaceId: w,
                  matchId: parent!,
                  homeScore: input.homeScore,
                  awayScore: input.awayScore,
                  isOtherScore: input.isOtherScore,
                },
              })
            )
              throw new ServiceError(409, 'DUPLICATE_SCORE');
            return scoreOddToDTO(
              await tx.scoreOdd.create({
                data: {
                  ...input,
                  ...authors,
                  matchId: parent!,
                  multiplier: scaled,
                  source: 'manual',
                },
              }),
            );
          }
          case 'odd.update': {
            const input = updateScoreOddInputSchema.parse(c.body);
            const row = await tx.scoreOdd.findFirst({
              where: { workspaceId: w, id: id!, deletedAt: null },
            });
            if (!row) throw new ServiceError(404, 'NOT_FOUND');
            await this.editable(tx, w, row.matchId);
            checkVersion(scoreOddToDTO(row), input);
            const count = await tx.betEntry.count({
              where: { workspaceId: w, scoreOddId: row.id, deletedAt: null },
            });
            const changed = input.multiplier !== row.multiplier.toString();
            return {
              odd: scoreOddToDTO(
                await tx.scoreOdd.update({
                  where: { id: id! },
                  data: {
                    multiplier: multiplier(input.multiplier),
                    isActive: input.isActive,
                    ...change,
                  },
                }),
              ),
              warning: count && changed ? 'EXISTING_BETS_UNCHANGED' : null,
            };
          }
          case 'player.create': {
            const input = createPlayerInputSchema.parse(c.body);
            return playerToDTO(
              await tx.player.create({
                data: {
                  ...authors,
                  ...input,
                  normalizedName: input.name
                    .normalize('NFKD')
                    .replace(/\p{Diacritic}/gu, '')
                    .toLowerCase()
                    .replace(/đ/gu, 'd')
                    .trim(),
                },
              }),
            );
          }
          case 'player.update': {
            const { expectedVersion, ...input } = updatePlayerInputSchema.parse(
              c.body,
            );
            const row = await tx.player.findFirst({
              where: { workspaceId: w, id: id!, deletedAt: null },
            });
            if (!row) throw new ServiceError(404, 'NOT_FOUND');
            checkVersion(playerToDTO(row), { expectedVersion });
            return playerToDTO(
              await tx.player.update({
                where: { id: id! },
                data: {
                  ...defined(input),
                  ...(input.name
                    ? {
                        normalizedName: input.name
                          .normalize('NFKD')
                          .replace(/\p{Diacritic}/gu, '')
                          .toLowerCase()
                          .replace(/đ/gu, 'd')
                          .trim(),
                      }
                    : {}),
                  ...change,
                },
              }),
            );
          }
          case 'bet.create': {
            const { expectedOddVersion, ...input } =
              createBetEntryInputSchema.parse(c.body);
            await this.editable(tx, w, parent!, true);
            const odd = await tx.scoreOdd.findFirst({
              where: {
                workspaceId: w,
                matchId: parent!,
                id: input.scoreOddId,
                deletedAt: null,
                isActive: true,
              },
            });
            const player = await tx.player.findFirst({
              where: {
                workspaceId: w,
                id: input.playerId,
                deletedAt: null,
                isArchived: false,
              },
            });
            if (!odd || !player) throw new ServiceError(404, 'NOT_FOUND');
            if (expectedOddVersion !== undefined)
              checkVersion(scoreOddToDTO(odd), {
                expectedVersion: expectedOddVersion,
              });
            return betEntryToDTO(
              await tx.betEntry.create({
                data: {
                  ...authors,
                  ...input,
                  matchId: parent!,
                  coins: BigInt(input.coins),
                  multiplierSnapshot: odd.multiplier,
                  multiplierScale: odd.multiplierScale,
                  scoreLabelSnapshot: odd.isOtherScore
                    ? 'otherScore'
                    : `${odd.homeScore}-${odd.awayScore}`,
                },
              }),
            );
          }
          case 'bet.update':
          case 'bet.delete': {
            const row = await tx.betEntry.findFirst({
              where: { workspaceId: w, id: id!, deletedAt: null },
            });
            if (!row) throw new ServiceError(404, 'NOT_FOUND');
            await this.editable(tx, w, row.matchId);
            const input = c.body as { expectedVersion: number };
            checkVersion(betEntryToDTO(row), input);
            const data =
              entity === 'bet.delete'
                ? { deletedAt: new Date() }
                : (() => {
                    const x = updateBetEntryInputSchema.parse(c.body);
                    return { coins: BigInt(x.coins), note: x.note };
                  })();
            return betEntryToDTO(
              await tx.betEntry.update({
                where: { id: id! },
                data: { ...defined(data), ...change },
              }),
            );
          }
          case 'sync.request': {
            const input = c.body as {
              type: 'competitions' | 'fixtures' | 'liveScores' | 'finalScores';
            };
            return syncJobToDTO(
              await tx.syncJob.create({
                data: {
                  ...authors,
                  type: input.type,
                  idempotencyKey: `manual:${c.key}`,
                  provider: process.env.FOOTBALL_PROVIDER ?? 'mock',
                },
              }),
            );
          }
          default:
            throw new ServiceError(404, 'NOT_FOUND');
        }
      },
    );
  }
}
