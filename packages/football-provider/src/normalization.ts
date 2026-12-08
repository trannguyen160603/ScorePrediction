import { z } from 'zod';
import type {
  FootballCompetition,
  FootballFixture,
  FootballScoreUpdate,
  FootballSeason,
  FootballTeam,
  FootballTeamLogo,
} from '@scoreprediction/domain';
import { ProviderInvalidResponseError } from './errors.js';
import type { FootballProviderOperation } from './provider.js';

const id = z.string().trim().min(1).max(255);
const timestamp = z.iso.datetime().nullable();
const identity = {
  provider: id,
  externalId: id,
  providerLastUpdatedAt: timestamp,
};
const logoUrl = z
  .url()
  .refine((value) => {
    try {
      return ['http:', 'https:'].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  })
  .nullable();
const score = z
  .strictObject({
    home: z.number().int().min(0).max(2147483647),
    away: z.number().int().min(0).max(2147483647),
  })
  .nullable();
const resultState = {
  matchStatus: z.enum([
    'upcoming',
    'live',
    'finished',
    'postponed',
    'cancelled',
  ]),
  providerPeriod: z.enum([
    'notStarted',
    'firstHalf',
    'halftime',
    'secondHalf',
    'finished',
  ]),
  minute: z.number().int().min(0).nullable(),
  rawScore: score,
  regulationScore: score,
  regulationTimeComplete: z.boolean(),
  isExtraTime: z.boolean(),
  isPenaltyShootout: z.boolean(),
  resultConfidence: z.number().min(0).max(1).nullable(),
};
export const footballCompetitionSchema: z.ZodType<FootballCompetition> =
  z.strictObject({
    ...identity,
    name: id,
    countryCode: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .nullable(),
  });
export const footballSeasonSchema: z.ZodType<FootballSeason> = z
  .strictObject({
    ...identity,
    competitionExternalId: id,
    name: id,
    startsOn: z.iso.date(),
    endsOn: z.iso.date(),
  })
  .refine((value) => value.startsOn <= value.endsOn);
export const footballTeamSchema: z.ZodType<FootballTeam> = z.strictObject({
  ...identity,
  name: id,
  participations: z.array(
    z.strictObject({
      competitionExternalId: id,
      seasonExternalId: id.nullable(),
    }),
  ),
  logoUrl,
});
export const footballFixtureSchema: z.ZodType<FootballFixture> = z
  .strictObject({
    ...identity,
    ...resultState,
    competitionExternalId: id,
    seasonExternalId: id.nullable(),
    homeTeamExternalId: id,
    awayTeamExternalId: id,
    homeTeam: id,
    awayTeam: id,
    matchDate: z.iso.datetime(),
  })
  .refine((value) => value.homeTeamExternalId !== value.awayTeamExternalId)
  .refine(
    (value) => !value.regulationTimeComplete || value.regulationScore !== null,
  );
export const footballScoreUpdateSchema: z.ZodType<FootballScoreUpdate> = z
  .strictObject({
    ...resultState,
    provider: id,
    fixtureExternalId: id,
    providerLastUpdatedAt: timestamp,
  })
  .refine(
    (value) => !value.regulationTimeComplete || value.regulationScore !== null,
  );
export const footballTeamLogoSchema: z.ZodType<FootballTeamLogo> =
  z.strictObject({
    provider: id,
    teamExternalId: id,
    logoUrl,
    providerLastUpdatedAt: timestamp,
  });

// Real adapters first map vendor fields into these shapes, then call this boundary.
// Raw vendor DTOs are never part of FootballDataProvider's public result types.
export function normalizeProviderRecord<
  T extends { readonly provider: string },
>(
  schema: z.ZodType<T>,
  input: unknown,
  provider: string,
  operation?: FootballProviderOperation,
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success || parsed.data.provider !== provider)
    throw new ProviderInvalidResponseError(
      provider,
      operation ? { operation } : {},
    );
  return parsed.data;
}
