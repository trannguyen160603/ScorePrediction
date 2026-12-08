import { z } from 'zod';
import { expectedVersion } from './operations.js';
import { positiveInt64Schema } from './domain.js';
export const resultInputSchema = z
  .strictObject({
    expectedVersion,
    mode: z.enum(['score', 'void']),
    homeScore: z.number().int().min(0).max(2147483647).nullable(),
    awayScore: z.number().int().min(0).max(2147483647).nullable(),
    source: z.enum(['api', 'manualOverride']),
    reason: z.string().trim().min(3).max(500),
  })
  .refine((x) =>
    x.mode === 'score'
      ? x.homeScore !== null && x.awayScore !== null
      : x.homeScore === null && x.awayScore === null,
  );
export type ResultInput = z.infer<typeof resultInputSchema>;
export const settlementInputSchema = resultInputSchema.safeExtend({
  previewToken: z.string().regex(/^[a-f0-9]{64}$/),
});
export const reopenInputSchema = z.strictObject({
  expectedVersion,
  reason: z.string().trim().min(3).max(500),
});
export const statisticsQuerySchema = z.strictObject({
  period: z.enum(['day', 'week', 'month', 'all']).default('day'),
  date: z.iso.date().optional(),
  leagueId: z.uuid().optional(),
  minimumMatches: z.coerce.number().int().min(1).max(10000).default(1),
  metric: z.enum(['wins', 'payout', 'rate']).default('wins'),
});
export const reportInputSchema = z.strictObject({
  reportDate: z.iso.date(),
  fileFormat: z.enum(['xlsx', 'csv']).default('xlsx'),
});
export const oddsImportInputSchema = z.strictObject({
  expectedVersion,
  expectedGridRevision: z.string().regex(/^[a-f0-9]{64}$/),
  mode: z.enum(['merge', 'replace']),
  acknowledged: z.literal(true),
  rows: z
    .array(
      z
        .strictObject({
          homeScore: z.number().int().min(0).max(99).nullable(),
          awayScore: z.number().int().min(0).max(99).nullable(),
          isOtherScore: z.boolean(),
          multiplier: positiveInt64Schema,
          sourceConfidence: z.number().min(0).max(1),
        })
        .refine((x) =>
          x.isOtherScore
            ? x.homeScore === null && x.awayScore === null
            : x.homeScore !== null && x.awayScore !== null,
        ),
    )
    .min(1)
    .max(100),
});
const amount = z.string().regex(/^-?(0|[1-9][0-9]*)$/);
const count = z.number().int().min(0);
const playerSettlement = z.object({
  playerId: z.uuid(),
  name: z.string(),
  coins: amount,
  payout: amount,
  previousPayout: amount,
  delta: amount,
});
export const settlementPreviewResponseSchema = z.object({
  matchVersion: expectedVersion,
  previewToken: z.string(),
  resultType: z.enum(['exactScore', 'otherScore', 'cancelled']),
  totalCoins: amount,
  totalPayout: amount,
  previousPayout: amount,
  profit: amount,
  delta: amount,
  players: z.array(playerSettlement),
  lines: z.array(
    z.object({
      betId: z.uuid(),
      playerId: z.uuid(),
      coins: amount,
      status: z.enum(['won', 'lost', 'voided']),
      rawPayoutNumerator: amount,
      rawPayoutScale: z.literal(100),
      payout: amount,
      previousPayout: amount,
      delta: amount,
    }),
  ),
});
export const statisticsResponseSchema = z.object({
  matchCount: count,
  betCount: count,
  playerCount: count,
  totalCoins: amount,
  settledCoins: amount,
  pendingCoins: amount,
  totalPayout: amount,
  profit: amount,
  settledProfit: amount,
  won: count,
  lost: count,
  voided: count,
  decidedEntries: count,
  winRate: z.number().min(0).max(1),
  topScores: z.array(
    z.object({ label: z.string(), entries: count, coins: amount }),
  ),
  leaderboard: z.array(
    z.object({
      playerId: z.uuid(),
      name: z.string(),
      wonMatches: count,
      totalMatches: count,
      payout: amount,
      winRate: z.number().min(0).max(1),
    }),
  ),
  bigWins: z.array(
    z.object({
      betId: z.uuid(),
      playerName: z.string(),
      scoreLabel: z.string(),
      payout: amount,
    }),
  ),
  syncErrors: z.array(
    z.object({
      id: z.uuid(),
      code: z.string().nullable(),
      type: z.string(),
      updatedAt: z.iso.datetime(),
    }),
  ),
  timezone: z.string(),
  date: z.iso.date(),
  period: z.enum(['day', 'week', 'month', 'all']),
  from: z.iso.datetime().nullable(),
  to: z.iso.datetime().nullable(),
  lastSyncAt: z.iso.datetime().nullable(),
});
