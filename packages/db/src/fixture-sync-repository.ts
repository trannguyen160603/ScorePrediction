import { createHash } from 'node:crypto';
import { Prisma, type PrismaClient, type SyncJobType } from '@prisma/client';
import type {
  FootballCompetition,
  FootballFixture,
  FootballTeam,
  FootballScoreUpdate,
  FootballTeamLogo,
} from '@scoreprediction/domain';
import { serialTransaction } from './operations-repository.js';

const stable = (x: unknown) => JSON.stringify(x);
export class FixtureSyncRepository {
  constructor(private readonly db: PrismaClient) {}
  async schedule(
    provider: string,
    bucket: string,
    types: readonly SyncJobType[] = [
      'competitions',
      'fixtures',
      'liveScores',
      'finalScores',
    ],
  ) {
    const workspaces = await this.db.workspace.findMany({
      where: { deletedAt: null },
      select: { id: true },
    });
    for (const w of workspaces) {
      for (const type of types) {
        await this.db.syncJob.upsert({
          where: {
            workspaceId_idempotencyKey: {
              workspaceId: w.id,
              idempotencyKey: `${provider}:${type}:${bucket}`,
            },
          },
          create: {
            workspaceId: w.id,
            provider,
            type,
            idempotencyKey: `${provider}:${type}:${bucket}`,
          },
          update: {},
        });
      }
    }
  }
  async claim(provider: string, now = new Date()) {
    const cooldown = await this.db.syncJob.findFirst({
      where: {
        provider,
        status: 'queued',
        lastErrorCode: 'RATE_LIMITED',
        availableAt: { gt: now },
      },
    });
    if (cooldown) return null;
    // Expired leases are retried; settlement is intentionally consumed only in step 10.
    await this.db.syncJob.updateMany({
      where: {
        provider,
        type: { in: ['competitions', 'fixtures', 'liveScores', 'finalScores'] },
        status: 'running',
        lockedAt: { lt: new Date(now.getTime() - 600_000) },
      },
      data: { status: 'queued', lockedAt: null },
    });
    return serialTransaction(this.db, async (tx) => {
      const job = await tx.syncJob.findFirst({
        where: {
          provider,
          type: {
            in: ['competitions', 'fixtures', 'liveScores', 'finalScores'],
          },
          status: 'queued',
          availableAt: { lte: now },
          workspace: { deletedAt: null },
        },
        orderBy: [{ availableAt: 'asc' }, { createdAt: 'asc' }],
      });
      if (!job) return null;
      const claimed = await tx.syncJob.updateMany({
        where: { id: job.id, status: 'queued', version: job.version },
        data: {
          status: 'running',
          attempts: { increment: 1 },
          lockedAt: now,
          version: { increment: 1 },
        },
      });
      return claimed.count ? { ...job, attempts: job.attempts + 1 } : null;
    });
  }
  followed(workspaceId: string, provider: string) {
    return this.db.league.findMany({
      where: {
        workspaceId,
        provider,
        isFollowed: true,
        isArchived: false,
        deletedAt: null,
      },
    });
  }
  async competitions(
    workspaceId: string,
    records: readonly FootballCompetition[],
  ) {
    for (const item of records)
      await serialTransaction(this.db, async (tx) => {
        const key = {
          workspaceId,
          provider: item.provider,
          externalId: item.externalId,
        };
        const old = await tx.league.findUnique({
          where: { workspaceId_provider_externalId: key },
        });
        if (!old) await tx.league.create({ data: { ...key, name: item.name } });
        else if (!old.deletedAt && old.name !== item.name)
          await tx.league.update({
            where: { id: old.id },
            data: { name: item.name, version: { increment: 1 } },
          });
      });
  }
  async season(workspaceId: string, leagueId: string, name: string) {
    await this.db.league.updateMany({
      where: { id: leagueId, workspaceId, NOT: { season: name } },
      data: { season: name, version: { increment: 1 } },
    });
    await this.db.league.updateMany({
      where: { id: leagueId, workspaceId, season: null },
      data: { season: name, version: { increment: 1 } },
    });
  }
  async teams(workspaceId: string, records: readonly FootballTeam[]) {
    for (const team of records)
      await serialTransaction(this.db, async (tx) => {
        const key = {
          workspaceId,
          provider: team.provider,
          externalId: team.externalId,
        };
        const data = { name: team.name, logoUrl: team.logoUrl };
        const old = await tx.team.findUnique({
          where: { workspaceId_provider_externalId: key },
        });
        if (!old) await tx.team.create({ data: { ...key, ...data } });
        else if (
          !old.deletedAt &&
          (old.name !== data.name || old.logoUrl !== data.logoUrl)
        )
          await tx.team.update({
            where: { id: old.id },
            data: { ...data, version: { increment: 1 } },
          });
      });
  }
  async logos(workspaceId: string, records: readonly FootballTeamLogo[]) {
    for (const item of records)
      await this.db.team.updateMany({
        where: {
          workspaceId,
          provider: item.provider,
          externalId: item.teamExternalId,
          deletedAt: null,
          NOT: { logoUrl: item.logoUrl },
        },
        data: { logoUrl: item.logoUrl, version: { increment: 1 } },
      });
  }
  async fixture(
    workspaceId: string,
    leagueId: string,
    item: FootballFixture,
    stale: boolean,
  ) {
    await serialTransaction(this.db, async (tx) => {
      const key = {
        workspaceId,
        provider: item.provider,
        externalId: item.externalId,
      };
      const old = await tx.match.findUnique({
        where: { workspaceId_provider_externalId: key },
      });
      if (old?.deletedAt) return;
      const teams = await tx.team.findMany({
        where: {
          workspaceId,
          provider: item.provider,
          externalId: {
            in: [item.homeTeamExternalId, item.awayTeamExternalId],
          },
          deletedAt: null,
        },
      });
      const identity = {
        leagueId,
        homeTeam: item.homeTeam,
        awayTeam: item.awayTeam,
        homeTeamId:
          teams.find((x) => x.externalId === item.homeTeamExternalId)?.id ??
          null,
        awayTeamId:
          teams.find((x) => x.externalId === item.awayTeamExternalId)?.id ??
          null,
        matchDate: new Date(item.matchDate),
      };
      const row =
        old ?? (await tx.match.create({ data: { ...key, ...identity } }));
      await this.applyResult(tx, workspaceId, row, item, stale, identity);
    });
  }
  async score(workspaceId: string, item: FootballScoreUpdate, stale: boolean) {
    await serialTransaction(this.db, async (tx) => {
      const row = await tx.match.findUnique({
        where: {
          workspaceId_provider_externalId: {
            workspaceId,
            provider: item.provider,
            externalId: item.fixtureExternalId,
          },
        },
      });
      if (!row || row.deletedAt) return;
      await this.applyResult(tx, workspaceId, row, item, stale);
    });
  }
  private async applyResult(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    row: NonNullable<Awaited<ReturnType<PrismaClient['match']['findUnique']>>>,
    item: FootballScoreUpdate | FootballFixture,
    stale: boolean,
    identity: Record<string, unknown> = {},
  ) {
    const sourceDate = item.providerLastUpdatedAt
      ? new Date(item.providerLastUpdatedAt)
      : null;
    // Unknown/older events cannot replace a result from a known newer snapshot.
    if (
      row.providerLastUpdatedAt &&
      (!sourceDate || sourceDate < row.providerLastUpdatedAt)
    )
      return;
    const result =
      row.resultSource === 'manualOverride' || row.bettingStatus === 'settled'
        ? {}
        : {
            matchStatus: item.matchStatus,
            providerPeriod: item.providerPeriod,
            providerLastUpdatedAt: sourceDate,
            isExtraTime: item.isExtraTime,
            isPenaltyShootout: item.isPenaltyShootout,
            providerHomeScoreRaw: item.rawScore?.home ?? null,
            providerAwayScoreRaw: item.rawScore?.away ?? null,
            actualHomeScore: item.regulationTimeComplete
              ? (item.regulationScore?.home ?? null)
              : null,
            actualAwayScore: item.regulationTimeComplete
              ? (item.regulationScore?.away ?? null)
              : null,
            regulationTimeComplete: item.regulationTimeComplete,
            providerResultConfidence: item.resultConfidence,
            ...(item.matchStatus !== 'upcoming' && row.bettingStatus === 'open'
              ? { bettingStatus: 'locked' as const }
              : {}),
          };
    const data = { ...identity, ...result };
    const changed =
      !row.resultSyncedAt ||
      Object.entries(data).some(
        ([k, v]) =>
          stable((row as unknown as Record<string, unknown>)[k]) !== stable(v),
      );
    const current = await tx.match.update({
      where: { id: row.id },
      data: {
        ...data,
        lastSyncAt: new Date(),
        updatedAt: changed ? new Date() : row.updatedAt,
        resultSyncedAt:
          changed || !row.resultSyncedAt ? new Date() : row.resultSyncedAt,
        syncStatus: stale ? 'stale' : 'ok',
        syncErrorCode: null,
        ...(changed ? { version: { increment: 1 } } : {}),
      },
    });
    if (
      current.matchStatus === 'finished' &&
      current.regulationTimeComplete &&
      current.actualHomeScore !== null &&
      current.actualAwayScore !== null &&
      (current.providerResultConfidence ?? 0) >= 0.9 &&
      current.resultSource === 'api' &&
      current.bettingStatus !== 'settled' &&
      !stale
    ) {
      const signature = createHash('sha256')
        .update(
          `${current.actualHomeScore}:${current.actualAwayScore}:${current.providerLastUpdatedAt?.toISOString()}`,
        )
        .digest('hex')
        .slice(0, 32);
      const key = `settlement:${row.id}:${current.version}:${signature}`;
      await tx.syncJob.upsert({
        where: {
          workspaceId_idempotencyKey: { workspaceId, idempotencyKey: key },
        },
        create: {
          workspaceId,
          type: 'settlement',
          provider: item.provider,
          idempotencyKey: key,
          payload: {
            matchId: row.id,
            matchVersion: current.version,
            home: current.actualHomeScore,
            away: current.actualAwayScore,
          },
        },
        update: {},
      });
    }
  }
  async finish(id: string) {
    await this.db.syncJob.update({
      where: { id },
      data: {
        status: 'completed',
        finishedAt: new Date(),
        lockedAt: null,
        lastErrorCode: null,
        version: { increment: 1 },
      },
    });
  }
  async fail(
    job: {
      id: string;
      workspaceId: string;
      provider: string | null;
      type: SyncJobType;
    },
    code: string,
    retryAt: Date | null,
  ) {
    await this.db.$transaction(async (tx) => {
      await tx.syncJob.update({
        where: { id: job.id },
        data: {
          status: retryAt ? 'queued' : 'deadLetter',
          availableAt: retryAt ?? new Date(),
          finishedAt: retryAt ? null : new Date(),
          lockedAt: null,
          lastErrorCode: code,
          version: { increment: 1 },
        },
      });
      if (job.type !== 'competitions')
        await tx.match.updateMany({
          where: {
            workspaceId: job.workspaceId,
            provider: job.provider,
            deletedAt: null,
          },
          data: {
            syncStatus: 'error',
            syncErrorCode: code,
            version: { increment: 1 },
          },
        });
    });
  }
}
