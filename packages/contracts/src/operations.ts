import { z } from 'zod';
import { matchStatusSchema, positiveInt64Schema } from './domain.js';

export const expectedVersion = z.number().int().positive().max(2147483647);
export const mutationKeySchema = z.string().uuid();
export const followInputSchema = z.strictObject({
  expectedVersion,
  isFollowed: z.boolean(),
});
export const templateInputSchema = z.strictObject({
  expectedVersion,
  multiplier: positiveInt64Schema,
});
export const bettingInputSchema = z.strictObject({
  expectedVersion,
  bettingStatus: z.enum(['open', 'locked']),
});
export const versionInputSchema = z.strictObject({ expectedVersion });
export const fixtureQuerySchema = z
  .strictObject({
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
    status: matchStatusSchema.optional(),
    leagueId: z.uuid().optional(),
    q: z.string().trim().max(100).optional(),
    followed: z.enum(['true', 'false']).optional(),
    cursor: z.uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(100),
  })
  .refine((x) => !x.from || !x.to || x.from < x.to);
export const searchQuerySchema = z.strictObject({
  q: z.string().trim().max(100).default(''),
});
export const syncRequestSchema = z.strictObject({
  type: z
    .enum(['competitions', 'fixtures', 'liveScores', 'finalScores'])
    .default('competitions'),
});
export type FixtureQuery = z.infer<typeof fixtureQuerySchema>;

export const updateFixtureInputSchema = z
  .strictObject({
    expectedVersion,
    leagueId: z.uuid().nullable(),
    homeTeam: z.string().trim().min(1).max(255),
    awayTeam: z.string().trim().min(1).max(255),
    matchDate: z.iso.datetime(),
  })
  .refine(
    (x) => x.homeTeam.toLocaleLowerCase() !== x.awayTeam.toLocaleLowerCase(),
  );
