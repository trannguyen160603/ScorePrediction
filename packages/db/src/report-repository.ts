import { createHash } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import {
  addCalendarDays,
  localDate,
  statistics,
  type ReportSnapshot,
  type ReportTable,
} from '@scoreprediction/domain';
import { reportInputSchema } from '@scoreprediction/contracts';
import {
  OperationsRepository,
  authorize,
  serialTransaction,
  type MutationContext,
} from './operations-repository.js';
import { statisticsDataset } from './statistics-repository.js';
import { dailyReportExportToDTO } from './domain-mappers.js';
import { ServiceError } from './repository.js';
const json = (x: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(x)) as Prisma.InputJsonValue;
export class ReportRepository {
  constructor(private readonly db: PrismaClient) {}
  private async queue(
    tx: Prisma.TransactionClient,
    w: string,
    date: string,
    format: 'xlsx' | 'csv',
    actor: string | null,
  ) {
    const d = await statisticsDataset(tx, w, { period: 'day', date });
    const summary = statistics(d.matches.length, d.bets);
    const snapshotVersion = createHash('sha256')
      .update(
        JSON.stringify({
          date,
          timezone: d.workspace.timezone,
          matches: d.matches.map((m) => [
            m.id,
            m.version,
            m.matchStatus,
            m.bettingStatus,
            m.actualHomeScore,
            m.actualAwayScore,
            m.resultSource,
            m.bets.map((b) => [b.id, b.version]),
            m.scoreOdds.map((o) => [o.id, o.version]),
          ]),
          errors: d.syncErrors.map((x) => [x.id, x.version]),
        }),
      )
      .digest('hex');
    const existing = await tx.dailyReportExport.findUnique({
      where: {
        workspaceId_reportDate_timezone_fileFormat_snapshotVersion: {
          workspaceId: w,
          reportDate: new Date(date + 'T00:00:00Z'),
          timezone: d.workspace.timezone,
          fileFormat: format,
          snapshotVersion,
        },
      },
    });
    if (existing) {
      if (existing.status === 'failed') {
        await tx.dailyReportExport.update({
          where: { id: existing.id },
          data: {
            status: 'queued',
            errorCode: null,
            version: { increment: 1 },
          },
        });
        await tx.syncJob.updateMany({
          where: { workspaceId: w, idempotencyKey: `report:${existing.id}` },
          data: {
            status: 'queued',
            attempts: 0,
            availableAt: new Date(),
            lastErrorCode: null,
          },
        });
        return dailyReportExportToDTO(
          await tx.dailyReportExport.findUniqueOrThrow({
            where: { id: existing.id },
          }),
        );
      }
      return dailyReportExportToDTO(existing);
    }
    const generatedAt = new Date().toISOString();
    const tables: ReportTable[] = [
      {
        name: 'Summary',
        headers: ['Metric', 'Value'],
        rows: [
          ['reportDate', date],
          ['timezone', d.workspace.timezone],
          ['generatedAt', generatedAt],
          ['generatedByAdminId', actor ?? 'system'],
          ['snapshotVersion', snapshotVersion],
          ['regulationTime', '90 minutes + stoppage time only'],
          ...Object.entries(summary)
            .filter(([, v]) => typeof v === 'string' || typeof v === 'number')
            .map(([k, v]) => [k, v as string | number]),
          [
            'lastSync',
            d.matches
              .map((m) => m.lastSyncAt?.toISOString() ?? '')
              .sort()
              .at(-1) ?? '',
          ],
        ],
      },
      {
        name: 'Matches',
        headers: [
          'Match ID',
          'League',
          'Kickoff UTC',
          'Home',
          'Away',
          'Match status',
          'Betting status',
          'Regulation home',
          'Regulation away',
          'Result source',
          'Settled at',
          'Last sync',
        ],
        rows: d.matches.map((m) => [
          m.id,
          m.league?.name ?? '',
          m.matchDate.toISOString(),
          m.homeTeam,
          m.awayTeam,
          m.matchStatus,
          m.bettingStatus,
          m.actualHomeScore,
          m.actualAwayScore,
          m.resultSource,
          m.settledAt?.toISOString() ?? null,
          m.lastSyncAt?.toISOString() ?? null,
        ]),
      },
      {
        name: 'Bets',
        headers: [
          'Bet ID',
          'Match ID',
          'Player',
          'Score snapshot',
          'Coins',
          'Multiplier scaled',
          'Scale',
          'Rounding',
          'Status',
          'Payout',
          'Created by',
          'Created at',
        ],
        rows: d.matches.flatMap((m) =>
          m.bets.map((b) => [
            b.id,
            m.id,
            b.player.name,
            b.scoreLabelSnapshot,
            b.coins.toString(),
            b.multiplierSnapshot.toString(),
            b.multiplierScale,
            b.payoutRoundingMode,
            b.status,
            b.settledPayout?.toString() ?? null,
            b.createdByAdminId,
            b.createdAt.toISOString(),
          ]),
        ),
      },
      {
        name: 'Player Settlement',
        headers: [
          'Player ID',
          'Player',
          'Coins',
          'Payout',
          'Won entries',
          'Lost entries',
          'Voided entries',
          'Pending entries',
        ],
        rows: [...new Set(d.bets.map((b) => b.playerId))].map((id) => {
          const b = d.bets.filter((x) => x.playerId === id);
          return [
            id,
            b[0]!.playerName,
            b.reduce((s, x) => s + x.coins, 0n).toString(),
            b
              .filter((x) => x.status !== 'pending')
              .reduce((s, x) => s + (x.settledPayout ?? 0n), 0n)
              .toString(),
            b.filter((x) => x.status === 'won').length,
            b.filter((x) => x.status === 'lost').length,
            b.filter((x) => x.status === 'voided').length,
            b.filter((x) => x.status === 'pending').length,
          ];
        }),
      },
      {
        name: 'Exposure',
        headers: [
          'Match ID',
          'Score',
          'Received coins',
          'Potential payout if this score wins',
          'Entry count',
        ],
        rows: d.matches.flatMap((m) =>
          m.scoreOdds.map((o) => {
            const bets = m.bets.filter((b) => b.scoreOddId === o.id);
            return [
              m.id,
              o.isOtherScore ? 'otherScore' : `${o.homeScore}-${o.awayScore}`,
              m.bets.reduce((s, b) => s + b.coins, 0n).toString(),
              bets
                .reduce((s, b) => {
                  const n = b.coins * b.multiplierSnapshot;
                  return (
                    s +
                    n / 100n +
                    ((b.payoutRoundingMode === 'up' && n % 100n > 0n) ||
                    (b.payoutRoundingMode === 'halfUp' && n % 100n >= 50n)
                      ? 1n
                      : 0n)
                  );
                }, 0n)
                .toString(),
              bets.length,
            ];
          }),
        ),
      },
      {
        name: 'Sync Errors',
        headers: [
          'Job ID',
          'Type',
          'Provider',
          'Status',
          'Error',
          'Attempts',
          'Updated UTC',
        ],
        rows: d.syncErrors.map((j) => [
          j.id,
          j.type,
          j.provider,
          j.status,
          j.lastErrorCode,
          j.attempts,
          j.updatedAt.toISOString(),
        ]),
      },
    ];
    const snapshot: ReportSnapshot = {
      reportDate: date,
      timezone: d.workspace.timezone,
      generatedAt,
      snapshotVersion,
      tables,
    };
    const row = await tx.dailyReportExport.create({
      data: {
        workspaceId: w,
        reportDate: new Date(date + 'T00:00:00Z'),
        timezone: d.workspace.timezone,
        fileFormat: format,
        snapshotVersion,
        snapshot: json(snapshot),
        generatedByAdminId: actor,
        createdByAdminId: actor,
        updatedByAdminId: actor,
      },
    });
    await tx.syncJob.create({
      data: {
        workspaceId: w,
        type: 'dailyReport',
        provider: 'internal',
        idempotencyKey: `report:${row.id}`,
        payload: { reportId: row.id },
        createdByAdminId: actor,
      },
    });
    return dailyReportExportToDTO(row);
  }
  async request(context: MutationContext) {
    const input = reportInputSchema.parse(context.body);
    return new OperationsRepository(this.db).mutate(context, (tx) =>
      this.queue(
        tx,
        context.workspaceId,
        input.reportDate,
        input.fileFormat,
        context.actorId,
      ),
    );
  }
  async scheduleDaily() {
    for (const w of await this.db.workspace.findMany({
      where: { deletedAt: null },
      select: { id: true, timezone: true },
    })) {
      const date = addCalendarDays(localDate(new Date(), w.timezone), -1);
      // One automatic report per local day. A manual request can capture a later snapshot.
      await serialTransaction(this.db, async (tx) => {
        const exists = await tx.dailyReportExport.findFirst({
          where: {
            workspaceId: w.id,
            reportDate: new Date(date + 'T00:00:00Z'),
            fileFormat: 'xlsx',
          },
        });
        if (!exists) await this.queue(tx, w.id, date, 'xlsx', null);
      });
    }
  }
  async list(actor: string, w: string) {
    return this.db.$transaction(async (tx) => {
      await authorize(tx, actor, w);
      return (
        await tx.dailyReportExport.findMany({
          where: { workspaceId: w, deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 100,
        })
      ).map(dailyReportExportToDTO);
    });
  }
  async download(actor: string, w: string, id: string, csv = false) {
    return this.db.$transaction(async (tx) => {
      await authorize(tx, actor, w);
      const r = await tx.dailyReportExport.findFirst({
        where: { id, workspaceId: w, deletedAt: null },
      });
      if (!r) throw new ServiceError(404, 'NOT_FOUND');
      const data = csv ? r.csvContent : r.fileContent;
      if (r.status !== 'completed' || !data)
        throw new ServiceError(409, 'REPORT_NOT_READY');
      return {
        data: Buffer.from(data),
        filename: `ScorePrediction-${r.reportDate.toISOString().slice(0, 10)}.${csv ? 'csv' : r.fileFormat}`,
        contentType:
          csv || r.fileFormat === 'csv'
            ? 'text/csv; charset=utf-8'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      };
    });
  }
  async pending(id: string, w: string) {
    const r = await this.db.dailyReportExport.findFirst({
      where: { id, workspaceId: w, deletedAt: null },
    });
    if (!r || !r.snapshot) throw new ServiceError(404, 'NOT_FOUND');
    if (r.status !== 'completed')
      await this.db.dailyReportExport.update({
        where: { id: r.id },
        data: { status: 'generating', version: { increment: 1 } },
      });
    return { snapshot: r.snapshot, format: r.fileFormat, status: r.status };
  }
  async complete(id: string, w: string, file: Uint8Array, csv: Uint8Array) {
    await this.db.dailyReportExport.update({
      where: { workspaceId_id: { workspaceId: w, id } },
      data: {
        fileContent: Uint8Array.from(file),
        csvContent: Uint8Array.from(csv),
        fileChecksum: createHash('sha256').update(file).digest('hex'),
        status: 'completed',
        generatedAt: new Date(),
        errorCode: null,
        version: { increment: 1 },
      },
    });
  }
  async failed(id: string, w: string) {
    await this.db.dailyReportExport.updateMany({
      where: { id, workspaceId: w, status: { not: 'completed' } },
      data: {
        status: 'failed',
        errorCode: 'REPORT_GENERATION_FAILED',
        version: { increment: 1 },
      },
    });
  }
}
