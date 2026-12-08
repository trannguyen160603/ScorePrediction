import { z } from 'zod';
import type {
  FootballFixture,
  FootballLastUpdated,
  FootballPage,
  FootballScoreUpdate,
  FootballSnapshotMetadata,
} from '@scoreprediction/domain';
import { mockFootballDataset, type MockFootballDataset } from './fixtures.js';
import {
  footballCompetitionSchema,
  footballFixtureSchema,
  footballScoreUpdateSchema,
  footballSeasonSchema,
  footballTeamLogoSchema,
  footballTeamSchema,
  normalizeProviderRecord,
} from './normalization.js';
import {
  type FootballProviderError,
  ProviderInvalidResponseError,
  ProviderStaleDataError,
} from './errors.js';
import {
  type FixturesQuery,
  type FootballDataProvider,
  type FootballProviderCapabilities,
  type FootballProviderOperation,
  type ProviderPagination,
  type ProviderRequestOptions,
  type SeasonsQuery,
  type TeamsQuery,
  type TeamLogosQuery,
} from './provider.js';

const id = z.string().min(1).max(255);
const pagination = {
  cursor: z
    .string()
    .regex(/^(0|[1-9][0-9]*)$/)
    .max(16)
    .optional(),
  limit: z.number().int().min(1).max(100).default(100),
};
const pageSchema = z.object(pagination);
const seasonsQuery = z.strictObject({
  ...pagination,
  competitionExternalId: id,
});
const teamsQuery = z.strictObject({
  ...pagination,
  competitionExternalId: id,
  seasonExternalId: id.optional(),
});
const fixturesQuery = z
  .strictObject({
    ...pagination,
    competitionExternalId: id.optional(),
    seasonExternalId: id.optional(),
    teamExternalId: id.optional(),
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
  })
  .refine(
    (query) =>
      !query.from ||
      !query.to ||
      Date.parse(query.from) <= Date.parse(query.to),
  );
const logosQuery = z.strictObject({
  ...pagination,
  teamExternalIds: z.array(id).max(100),
});

export interface MockFootballProviderOptions {
  readonly dataset?: MockFootballDataset;
  readonly now?: () => Date;
  readonly failures?: Partial<
    Readonly<Record<FootballProviderOperation, () => FootballProviderError>>
  >;
}

export class MockFootballDataProvider implements FootballDataProvider {
  readonly id = 'mock';
  readonly capabilities: FootballProviderCapabilities = Object.freeze({
    listCompetitions: true,
    listSeasons: true,
    listTeams: true,
    listFixtures: true,
    getLiveScores: true,
    getFinalScores: true,
    getTeamLogos: true,
    getLastUpdatedTime: true,
  });
  private readonly data: MockFootballDataset;
  private readonly clock: () => Date;
  private readonly failures: MockFootballProviderOptions['failures'];

  constructor(options: MockFootballProviderOptions = {}) {
    const input = structuredClone(options.dataset ?? mockFootballDataset);
    const envelope = z
      .strictObject({
        lastUpdatedAt: z.iso.datetime().nullable(),
        competitions: z.array(z.unknown()),
        seasons: z.array(z.unknown()),
        teams: z.array(z.unknown()),
        fixtures: z.array(z.unknown()),
      })
      .safeParse(input);
    if (!envelope.success) throw new ProviderInvalidResponseError(this.id);
    const records = envelope.data;
    this.data = {
      lastUpdatedAt: records.lastUpdatedAt,
      competitions: records.competitions.map((row) =>
        normalizeProviderRecord(footballCompetitionSchema, row, this.id),
      ),
      seasons: records.seasons.map((row) =>
        normalizeProviderRecord(footballSeasonSchema, row, this.id),
      ),
      teams: records.teams.map((row) =>
        normalizeProviderRecord(footballTeamSchema, row, this.id),
      ),
      fixtures: records.fixtures.map((row) =>
        normalizeProviderRecord(footballFixtureSchema, row, this.id),
      ),
    };
    this.clock = options.now ?? (() => new Date());
    this.failures = { ...options.failures };
    this.validateReferences();
  }

  private validateReferences() {
    const unique = (values: readonly string[]) =>
      new Set(values).size === values.length;
    const competitionIds = new Set(
      this.data.competitions.map((row) => row.externalId),
    );
    const seasonKey = (competition: string, season: string) =>
      JSON.stringify([competition, season]);
    const seasonIds = new Set(
      this.data.seasons.map((row) =>
        seasonKey(row.competitionExternalId, row.externalId),
      ),
    );
    const teamIds = new Set(this.data.teams.map((row) => row.externalId));
    const valid =
      unique([...this.data.competitions.map((row) => row.externalId)]) &&
      unique(
        this.data.seasons.map((row) =>
          seasonKey(row.competitionExternalId, row.externalId),
        ),
      ) &&
      unique(this.data.teams.map((row) => row.externalId)) &&
      unique(this.data.fixtures.map((row) => row.externalId)) &&
      this.data.seasons.every((row) =>
        competitionIds.has(row.competitionExternalId),
      ) &&
      this.data.teams.every((row) =>
        row.participations.every(
          (entry) =>
            competitionIds.has(entry.competitionExternalId) &&
            (entry.seasonExternalId === null ||
              seasonIds.has(
                seasonKey(entry.competitionExternalId, entry.seasonExternalId),
              )),
        ),
      ) &&
      this.data.fixtures.every(
        (row) =>
          competitionIds.has(row.competitionExternalId) &&
          teamIds.has(row.homeTeamExternalId) &&
          teamIds.has(row.awayTeamExternalId) &&
          (row.seasonExternalId === null ||
            seasonIds.has(
              seasonKey(row.competitionExternalId, row.seasonExternalId),
            )),
      );
    if (!valid) throw new ProviderInvalidResponseError(this.id);
  }

  private metadata(
    operation: FootballProviderOperation,
    lastUpdatedAt: string | null,
    options?: ProviderRequestOptions,
  ): FootballSnapshotMetadata {
    options?.signal?.throwIfAborted();
    const failure = this.failures?.[operation];
    if (failure) throw failure();
    const now = this.clock();
    if (!Number.isFinite(now.getTime()))
      throw new RangeError('Invalid provider clock');
    if (lastUpdatedAt !== null && Date.parse(lastUpdatedAt) > now.getTime())
      throw new ProviderInvalidResponseError(this.id, { operation });
    const maxAge = options?.maxAgeMs;
    if (maxAge !== undefined) {
      if (!Number.isFinite(maxAge) || maxAge < 0)
        throw new RangeError('maxAgeMs must be finite and nonnegative');
      if (
        lastUpdatedAt === null ||
        now.getTime() - Date.parse(lastUpdatedAt) > maxAge
      )
        throw new ProviderStaleDataError(this.id, lastUpdatedAt, maxAge, {
          operation,
        });
    }
    return {
      provider: this.id,
      source: 'mock',
      fetchedAt: now.toISOString(),
      lastUpdatedAt,
    };
  }

  private page<T extends { readonly providerLastUpdatedAt: string | null }>(
    items: readonly T[],
    query: ProviderPagination,
    operation: FootballProviderOperation,
    options?: ProviderRequestOptions,
  ): FootballPage<T> {
    const parsed = pageSchema.parse({
      cursor: query.cursor,
      limit: query.limit,
    });
    const offset = parsed.cursor === undefined ? 0 : Number(parsed.cursor);
    if (!Number.isSafeInteger(offset))
      throw new RangeError('Invalid provider cursor');
    const selected = items.slice(offset, offset + parsed.limit);
    const timestamps = selected.map((row) => row.providerLastUpdatedAt);
    const lastUpdatedAt = !timestamps.length
      ? this.data.lastUpdatedAt
      : timestamps.some((value) => value === null)
        ? null
        : timestamps.reduce((oldest, value) =>
            Date.parse(value!) < Date.parse(oldest!) ? value : oldest,
          );
    const metadata = this.metadata(operation, lastUpdatedAt, options);
    return {
      items: structuredClone(selected),
      nextCursor:
        offset + parsed.limit < items.length
          ? String(offset + parsed.limit)
          : null,
      metadata,
    };
  }

  private fixtures(query: FixturesQuery): readonly FootballFixture[] {
    const parsed = fixturesQuery.parse(query);
    return this.data.fixtures.filter(
      (row) =>
        (!parsed.competitionExternalId ||
          row.competitionExternalId === parsed.competitionExternalId) &&
        (!parsed.seasonExternalId ||
          row.seasonExternalId === parsed.seasonExternalId) &&
        (!parsed.teamExternalId ||
          row.homeTeamExternalId === parsed.teamExternalId ||
          row.awayTeamExternalId === parsed.teamExternalId) &&
        (!parsed.from ||
          Date.parse(row.matchDate) >= Date.parse(parsed.from)) &&
        (!parsed.to || Date.parse(row.matchDate) < Date.parse(parsed.to)),
    );
  }
  private scores(
    fixtures: readonly FootballFixture[],
  ): readonly FootballScoreUpdate[] {
    return fixtures.map((row) =>
      normalizeProviderRecord(
        footballScoreUpdateSchema,
        {
          provider: row.provider,
          fixtureExternalId: row.externalId,
          providerLastUpdatedAt: row.providerLastUpdatedAt,
          matchStatus: row.matchStatus,
          providerPeriod: row.providerPeriod,
          minute: row.minute,
          rawScore: row.rawScore,
          regulationScore: row.regulationScore,
          regulationTimeComplete: row.regulationTimeComplete,
          isExtraTime: row.isExtraTime,
          isPenaltyShootout: row.isPenaltyShootout,
          resultConfidence: row.resultConfidence,
        },
        this.id,
      ),
    );
  }

  async listCompetitions(
    query: ProviderPagination = {},
    options?: ProviderRequestOptions,
  ) {
    return this.page(
      this.data.competitions,
      query,
      'listCompetitions',
      options,
    );
  }
  async listSeasons(query: SeasonsQuery, options?: ProviderRequestOptions) {
    const parsed = seasonsQuery.parse(query);
    return this.page(
      this.data.seasons.filter(
        (row) => row.competitionExternalId === parsed.competitionExternalId,
      ),
      query,
      'listSeasons',
      options,
    );
  }
  async listTeams(query: TeamsQuery, options?: ProviderRequestOptions) {
    const parsed = teamsQuery.parse(query);
    return this.page(
      this.data.teams.filter((row) =>
        row.participations.some(
          (entry) =>
            entry.competitionExternalId === parsed.competitionExternalId &&
            (parsed.seasonExternalId === undefined ||
              entry.seasonExternalId === parsed.seasonExternalId),
        ),
      ),
      query,
      'listTeams',
      options,
    );
  }
  async listFixtures(
    query: FixturesQuery = {},
    options?: ProviderRequestOptions,
  ) {
    return this.page(this.fixtures(query), query, 'listFixtures', options);
  }
  async getLiveScores(
    query: FixturesQuery = {},
    options?: ProviderRequestOptions,
  ) {
    return this.page(
      this.scores(
        this.fixtures(query).filter((row) => row.matchStatus === 'live'),
      ),
      query,
      'getLiveScores',
      options,
    );
  }
  async getFinalScores(
    query: FixturesQuery = {},
    options?: ProviderRequestOptions,
  ) {
    return this.page(
      this.scores(
        this.fixtures(query).filter((row) => row.matchStatus === 'finished'),
      ),
      query,
      'getFinalScores',
      options,
    );
  }
  async getTeamLogos(query: TeamLogosQuery, options?: ProviderRequestOptions) {
    const parsed = logosQuery.parse(query);
    const ids = new Set(parsed.teamExternalIds);
    const items = this.data.teams
      .filter((row) => ids.has(row.externalId))
      .map((row) =>
        normalizeProviderRecord(
          footballTeamLogoSchema,
          {
            provider: row.provider,
            teamExternalId: row.externalId,
            logoUrl: row.logoUrl,
            providerLastUpdatedAt: row.providerLastUpdatedAt,
          },
          this.id,
        ),
      );
    return this.page(items, query, 'getTeamLogos', options);
  }
  async getLastUpdatedTime(
    options?: ProviderRequestOptions,
  ): Promise<FootballLastUpdated> {
    return {
      lastUpdatedAt: this.data.lastUpdatedAt,
      metadata: this.metadata(
        'getLastUpdatedTime',
        this.data.lastUpdatedAt,
        options,
      ),
    };
  }
}
