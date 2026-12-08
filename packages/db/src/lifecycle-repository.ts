import { createHash } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import {
  calculateSettlement,
  SettlementRuleError,
} from '@scoreprediction/domain';
import {
  resultInputSchema,
  settlementInputSchema,
  reopenInputSchema,
  oddsImportInputSchema,
  type ResultInput,
} from '@scoreprediction/contracts';
import {
  OperationsRepository,
  authorize,
  serialTransaction,
  MAX_MULTIPLIER,
  type MutationContext,
} from './operations-repository.js';
import { ServiceError } from './repository.js';
import { matchToDTO, scoreOddToDTO } from './domain-mappers.js';

type Tx = Prisma.TransactionClient;
const json = (x: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(x)) as Prisma.InputJsonValue;
export const gridRevision = (
  odds: readonly { id: string; version: number }[],
) =>
  createHash('sha256')
    .update(
      JSON.stringify(
        [...odds]
          .sort((a, b) => a.id.localeCompare(b.id))
          .map((x) => [x.id, x.version]),
      ),
    )
    .digest('hex');
export class LifecycleRepository {
  private readonly mutations: OperationsRepository;
  constructor(private readonly db: PrismaClient) {
    this.mutations = new OperationsRepository(db);
  }
  private async prepared(tx: Tx, w: string, id: string, input: ResultInput) {
    const match = await tx.match.findFirst({
      where: { workspaceId: w, id, deletedAt: null },
    });
    if (!match) throw new ServiceError(404, 'NOT_FOUND');
    if (match.version !== input.expectedVersion)
      throw new ServiceError(409, 'VERSION_CONFLICT', {
        current: matchToDTO(match),
        submitted: input,
      });
    if (
      input.source === 'api' &&
      (input.mode !== 'score' ||
        match.matchStatus !== 'finished' ||
        !match.regulationTimeComplete ||
        match.resultSource !== 'api' ||
        (match.providerResultConfidence ?? 0) < 0.9 ||
        !match.providerLastUpdatedAt ||
        Date.now() - match.providerLastUpdatedAt.getTime() > 900_000 ||
        match.providerLastUpdatedAt.getTime() > Date.now() + 60_000 ||
        match.actualHomeScore !== input.homeScore ||
        match.actualAwayScore !== input.awayScore)
    )
      throw new ServiceError(409, 'RESULT_NOT_READY');
    const odds = await tx.scoreOdd.findMany({
      where: { workspaceId: w, matchId: id, deletedAt: null },
      orderBy: { id: 'asc' },
    });
    const bets = await tx.betEntry.findMany({
      where: { workspaceId: w, matchId: id, deletedAt: null },
      include: { player: true },
      orderBy: { id: 'asc' },
    });
    const { expectedVersion: _, ...result } = input;
    void _;
    const previewToken = createHash('sha256')
      .update(
        JSON.stringify({
          match: [match.id, match.version],
          result,
          odds: odds.map((x) => [x.id, x.version]),
          bets: bets.map((x) => [x.id, x.version]),
        }),
      )
      .digest('hex');
    try {
      const summary = calculateSettlement(
        odds,
        bets.map((b) => ({
          ...b,
          previousPayout: b.settledPayout ?? b.previousSettledPayout ?? 0n,
        })),
        input.mode === 'void'
          ? { mode: 'void' }
          : {
              mode: 'score',
              homeScore: input.homeScore!,
              awayScore: input.awayScore!,
            },
      );
      return {
        match,
        bets,
        preview: {
          matchVersion: match.version,
          previewToken,
          ...summary,
          players: summary.players.map((p) => ({
            ...p,
            name: bets.find((b) => b.playerId === p.playerId)!.player.name,
          })),
        },
      };
    } catch (e) {
      if (e instanceof SettlementRuleError) throw new ServiceError(400, e.code);
      throw e;
    }
  }
  async preview(actor: string, w: string, id: string, body: unknown) {
    const input = resultInputSchema.parse(body);
    return this.db.$transaction(
      async (tx) => {
        await authorize(tx, actor, w);
        return (await this.prepared(tx, w, id, input)).preview;
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  private async apply(
    tx: Tx,
    w: string,
    id: string,
    input: ResultInput,
    prepared: Awaited<ReturnType<LifecycleRepository['prepared']>>,
    actor: string | null,
  ) {
    if (prepared.match.bettingStatus === 'open')
      throw new ServiceError(409, 'BETTING_MUST_BE_LOCKED');
    if (prepared.match.bettingStatus === 'settled')
      throw new ServiceError(409, 'ALREADY_SETTLED');
    const before = prepared.bets.map((b) => ({
      id: b.id,
      status: b.status,
      payout: b.settledPayout?.toString() ?? null,
      version: b.version,
    }));
    for (const line of prepared.preview.lines)
      await tx.betEntry.update({
        where: { id: line.betId },
        data: {
          status: line.status,
          settledPayout: BigInt(line.payout),
          version: { increment: 1 },
          updatedByAdminId: actor,
        },
      });
    const current = await tx.match.update({
      where: { id },
      data: {
        bettingStatus: 'settled',
        matchStatus: input.mode === 'void' ? 'cancelled' : 'finished',
        resultType: prepared.preview.resultType,
        resultSource: input.source,
        actualHomeScore: input.homeScore,
        actualAwayScore: input.awayScore,
        regulationTimeComplete: input.mode === 'score',
        settledAt: new Date(),
        version: { increment: 1 },
        updatedByAdminId: actor,
      },
    });
    await tx.auditEvent.create({
      data: {
        workspaceId: w,
        actorId: actor,
        updatedByAdminId: actor,
        entityType: 'match',
        entityId: id,
        action: 'settle',
        summary: input.reason,
        before: json({ match: matchToDTO(prepared.match), bets: before }),
        after: json({
          match: matchToDTO(current),
          settlement: prepared.preview,
        }),
      },
    });
    return { match: matchToDTO(current), settlement: prepared.preview };
  }
  async settle(context: MutationContext, id: string) {
    const input = settlementInputSchema.parse(context.body);
    return this.mutations.mutate({ ...context, target: id }, async (tx) => {
      const { previewToken, ...result } = input;
      const prepared = await this.prepared(tx, context.workspaceId, id, result);
      if (previewToken !== prepared.preview.previewToken)
        throw new ServiceError(409, 'PREVIEW_CHANGED');
      return this.apply(
        tx,
        context.workspaceId,
        id,
        result,
        prepared,
        context.actorId,
      );
    });
  }
  async reopen(context: MutationContext, id: string) {
    const input = reopenInputSchema.parse(context.body);
    return this.mutations.mutate({ ...context, target: id }, async (tx) => {
      const row = await tx.match.findFirst({
        where: { workspaceId: context.workspaceId, id, deletedAt: null },
      });
      if (!row) throw new ServiceError(404, 'NOT_FOUND');
      if (row.version !== input.expectedVersion)
        throw new ServiceError(409, 'VERSION_CONFLICT', {
          current: matchToDTO(row),
          submitted: input,
        });
      if (row.bettingStatus !== 'settled')
        throw new ServiceError(409, 'INVALID_REQUEST');
      const bets = await tx.betEntry.findMany({
        where: {
          workspaceId: context.workspaceId,
          matchId: id,
          deletedAt: null,
        },
      });
      for (const b of bets)
        await tx.betEntry.update({
          where: { id: b.id },
          data: {
            previousSettledPayout: b.settledPayout,
            settledPayout: null,
            status: 'pending',
            version: { increment: 1 },
            updatedByAdminId: context.actorId,
          },
        });
      const current = await tx.match.update({
        where: { id },
        data: {
          bettingStatus: 'locked',
          settledAt: null,
          resultSource: 'manualOverride',
          version: { increment: 1 },
          updatedByAdminId: context.actorId,
        },
      });
      await tx.auditEvent.create({
        data: {
          workspaceId: context.workspaceId,
          actorId: context.actorId,
          entityType: 'match',
          entityId: id,
          action: 'reopen',
          summary: input.reason,
          before: json({
            match: matchToDTO(row),
            payouts: bets.map((b) => ({
              id: b.id,
              payout: b.settledPayout?.toString() ?? null,
            })),
          }),
          after: json({ match: matchToDTO(current) }),
        },
      });
      return matchToDTO(current);
    });
  }
  async automatic(job: {
    id: string;
    workspaceId: string;
    provider: string | null;
    payload: Prisma.JsonValue;
  }) {
    return serialTransaction(this.db, async (tx) => {
      const payload = job.payload as {
        matchId?: string;
        matchVersion?: number;
      } | null;
      if (!payload?.matchId) return { skipped: true };
      const match = await tx.match.findFirst({
        where: {
          id: payload.matchId,
          workspaceId: job.workspaceId,
          deletedAt: null,
          workspace: { deletedAt: null },
        },
      });
      if (
        !match ||
        match.provider !== job.provider ||
        match.bettingStatus === 'settled' ||
        match.resultSource !== 'api' ||
        match.version !== payload.matchVersion
      )
        return { skipped: true };
      const input: ResultInput = {
        expectedVersion: match.version,
        mode: 'score',
        homeScore: match.actualHomeScore,
        awayScore: match.actualAwayScore,
        source: 'api',
        reason: 'provider.result',
      };
      try {
        const prepared = await this.prepared(
          tx,
          job.workspaceId,
          match.id,
          input,
        );
        return await this.apply(
          tx,
          job.workspaceId,
          match.id,
          input,
          prepared,
          null,
        );
      } catch (e) {
        if (e instanceof ServiceError && e.code === 'RESULT_NOT_READY')
          return { skipped: true };
        throw e;
      }
    });
  }
  async importOdds(context: MutationContext, id: string) {
    const input = oddsImportInputSchema.parse(context.body);
    return this.mutations.mutate({ ...context, target: id }, async (tx) => {
      const match = await tx.match.findFirst({
        where: { workspaceId: context.workspaceId, id, deletedAt: null },
      });
      if (!match) throw new ServiceError(404, 'NOT_FOUND');
      const old = await tx.scoreOdd.findMany({
        where: {
          workspaceId: context.workspaceId,
          matchId: id,
          deletedAt: null,
        },
      });
      if (
        match.version !== input.expectedVersion ||
        gridRevision(old) !== input.expectedGridRevision
      )
        throw new ServiceError(409, 'VERSION_CONFLICT', {
          current: { version: match.version, gridRevision: gridRevision(old) },
          submitted: { expectedVersion: input.expectedVersion },
        });
      if (match.bettingStatus === 'settled')
        throw new ServiceError(409, 'ALREADY_SETTLED');
      const labels = input.rows.map((r) =>
        r.isOtherScore ? 'otherScore' : `${r.homeScore}-${r.awayScore}`,
      );
      if (
        new Set(labels).size !== labels.length ||
        input.rows.some((r) => BigInt(r.multiplier) > MAX_MULTIPLIER)
      )
        throw new ServiceError(400, 'IMPORT_INVALID');
      if (input.mode === 'replace')
        await tx.scoreOdd.updateMany({
          where: {
            workspaceId: context.workspaceId,
            matchId: id,
            deletedAt: null,
          },
          data: {
            isActive: false,
            version: { increment: 1 },
            updatedByAdminId: context.actorId,
          },
        });
      for (const [displayOrder, row] of input.rows.entries()) {
        const existing = old.find(
          (o) =>
            o.isOtherScore === row.isOtherScore &&
            o.homeScore === row.homeScore &&
            o.awayScore === row.awayScore,
        );
        const data = {
          multiplier: BigInt(row.multiplier),
          source: 'ocr' as const,
          sourceConfidence: row.sourceConfidence,
          isActive: true,
          displayOrder,
          updatedByAdminId: context.actorId,
        };
        if (existing)
          await tx.scoreOdd.update({
            where: { id: existing.id },
            data: { ...data, version: { increment: 1 } },
          });
        else
          await tx.scoreOdd.create({
            data: {
              ...data,
              workspaceId: context.workspaceId,
              matchId: id,
              homeScore: row.homeScore,
              awayScore: row.awayScore,
              isOtherScore: row.isOtherScore,
              createdByAdminId: context.actorId,
            },
          });
      }
      await tx.match.update({
        where: { id },
        data: { version: { increment: 1 }, updatedByAdminId: context.actorId },
      });
      const after = await tx.scoreOdd.findMany({
        where: {
          workspaceId: context.workspaceId,
          matchId: id,
          deletedAt: null,
        },
      });
      await tx.auditEvent.create({
        data: {
          workspaceId: context.workspaceId,
          actorId: context.actorId,
          entityType: 'match',
          entityId: id,
          action: 'import',
          summary: `odds.ocr.${input.mode}`,
          before: json(old.map(scoreOddToDTO)),
          after: json(after.map(scoreOddToDTO)),
        },
      });
      return {
        odds: after.map(scoreOddToDTO),
        gridRevision: gridRevision(after),
      };
    });
  }
}
