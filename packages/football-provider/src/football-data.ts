import { z } from 'zod';
import type {
  FootballCompetition,
  FootballFixture,
  FootballPage,
  FootballScore,
  FootballScoreUpdate,
  FootballSeason,
  FootballTeam,
  FootballTeamLogo,
} from '@scoreprediction/domain';
import type {
  FootballDataProvider,
  FootballProviderOperation,
  FixturesQuery,
  ProviderPagination,
  ProviderRequestOptions,
  SeasonsQuery,
  TeamsQuery,
  TeamLogosQuery,
} from './provider.js';
import {
  ProviderInvalidResponseError,
  ProviderRateLimitError,
  ProviderStaleDataError,
  ProviderTimeoutError,
  ProviderUnauthorizedError,
  ProviderUnavailableError,
  FootballProviderError,
} from './errors.js';
import {
  footballCompetitionSchema,
  footballFixtureSchema,
  footballSeasonSchema,
  footballTeamSchema,
  normalizeProviderRecord,
} from './normalization.js';

const stamp = z.iso.datetime({ offset: true }).nullable().optional();
const identifier = z.number().int().positive();
const seasonSchema = z.object({
  id: identifier,
  startDate: z.iso.date(),
  endDate: z.iso.date(),
});
const competitionSchema = z.object({
  id: identifier,
  name: z.string().min(1),
  plan: z.string().optional(),
  lastUpdated: stamp,
  currentSeason: seasonSchema.nullable().optional(),
});
const teamSchema = z.object({
  id: identifier.nullable(),
  name: z.string().nullable(),
  crest: z.url().nullable().optional(),
  lastUpdated: stamp,
});
const pairSchema = z.object({
  home: z.number().int().min(0).nullable().optional(),
  away: z.number().int().min(0).nullable().optional(),
});
const matchSchema = z.object({
  id: identifier,
  utcDate: z.iso.datetime({ offset: true }),
  status: z.enum([
    'SCHEDULED',
    'TIMED',
    'IN_PLAY',
    'PAUSED',
    'EXTRA_TIME',
    'PENALTY_SHOOTOUT',
    'FINISHED',
    'SUSPENDED',
    'POSTPONED',
    'CANCELLED',
    'AWARDED',
  ]),
  minute: z.number().int().min(0).nullable().optional(),
  lastUpdated: stamp,
  competition: z.object({ id: identifier }),
  season: seasonSchema,
  homeTeam: teamSchema,
  awayTeam: teamSchema,
  score: z.object({
    duration: z
      .enum(['REGULAR', 'EXTRA_TIME', 'PENALTY_SHOOTOUT'])
      .nullable()
      .optional(),
    fullTime: pairSchema,
    halfTime: pairSchema.optional(),
    regularTime: pairSchema.optional(),
  }),
});
export type FootballDataMatch = z.infer<typeof matchSchema>;
const provider = 'football-data';
const timestamp = (value: string | null | undefined) =>
  value ? new Date(value).toISOString() : null;
function pair(
  value: z.infer<typeof pairSchema> | undefined,
): FootballScore | null {
  return value?.home != null && value.away != null
    ? { home: value.home, away: value.away }
    : null;
}
export function normalizeFootballDataMatch(
  input: unknown,
): FootballFixture | null {
  const parsed = matchSchema.safeParse(input);
  if (!parsed.success) throw new ProviderInvalidResponseError(provider);
  const m = parsed.data;
  // Future knockout opponents may be TBD. Never fabricate team IDs/names.
  if (!m.homeTeam.id || !m.awayTeam.id || !m.homeTeam.name || !m.awayTeam.name)
    return null;
  const finished = m.status === 'FINISHED';
  const extra =
    ['EXTRA_TIME', 'PENALTY_SHOOTOUT'].includes(m.score.duration ?? '') ||
    ['EXTRA_TIME', 'PENALTY_SHOOTOUT'].includes(m.status);
  const penalties =
    m.score.duration === 'PENALTY_SHOOTOUT' || m.status === 'PENALTY_SHOOTOUT';
  const raw = pair(m.score.fullTime);
  // fullTime includes extra-time/shootout totals. Only REGULAR may use it as 90-minute score.
  const regulation = finished
    ? (pair(m.score.regularTime) ??
      (m.score.duration === 'REGULAR' ? raw : null))
    : null;
  const live = ['IN_PLAY', 'PAUSED', 'EXTRA_TIME', 'PENALTY_SHOOTOUT'].includes(
    m.status,
  );
  const matchStatus =
    finished || m.status === 'AWARDED'
      ? 'finished'
      : live
        ? 'live'
        : ['SUSPENDED', 'POSTPONED'].includes(m.status)
          ? 'postponed'
          : m.status === 'CANCELLED'
            ? 'cancelled'
            : 'upcoming';
  const providerPeriod =
    matchStatus === 'finished'
      ? 'finished'
      : m.status === 'PAUSED'
        ? 'halftime'
        : live
          ? extra || (m.minute ?? 0) > 45 || pair(m.score.halfTime) !== null
            ? 'secondHalf'
            : 'firstHalf'
          : 'notStarted';
  return normalizeProviderRecord(
    footballFixtureSchema,
    {
      provider,
      externalId: String(m.id),
      competitionExternalId: String(m.competition.id),
      seasonExternalId: m.season.startDate.slice(0, 4),
      homeTeamExternalId: String(m.homeTeam.id),
      awayTeamExternalId: String(m.awayTeam.id),
      homeTeam: m.homeTeam.name,
      awayTeam: m.awayTeam.name,
      matchDate: timestamp(m.utcDate),
      matchStatus,
      providerPeriod,
      minute: m.minute ?? null,
      providerLastUpdatedAt: timestamp(m.lastUpdated),
      rawScore: raw,
      regulationScore: regulation,
      regulationTimeComplete: regulation !== null,
      isExtraTime: extra,
      isPenaltyShootout: penalties,
      resultConfidence: regulation ? 1 : null,
    },
    provider,
  );
}
export interface FootballDataOptions {
  apiKey?: string;
  fetch?: typeof globalThis.fetch;
  now?: () => Date;
  minIntervalMs?: number;
}
interface CacheEntry {
  value: unknown;
  expiresAt: number;
}
export class FootballDataProviderAdapter implements FootballDataProvider {
  readonly id = provider;
  readonly capabilities = Object.freeze({
    listCompetitions: true,
    listSeasons: true,
    listTeams: true,
    listFixtures: true,
    getLiveScores: true,
    getFinalScores: true,
    getTeamLogos: true,
    getLastUpdatedTime: true,
  });
  private readonly apiKey: string;
  private readonly fetcher: typeof globalThis.fetch;
  private readonly now: () => Date;
  private readonly minIntervalMs: number;
  private nextRequestAt = 0;
  private gate: Promise<void> = Promise.resolve();
  private readonly cache = new Map<string, CacheEntry>();
  private readonly logos = new Map<string, FootballTeamLogo>();
  private lastUpdatedAt: string | null = null;
  constructor(options: FootballDataOptions = {}) {
    this.apiKey = options.apiKey?.trim() ?? '';
    this.fetcher = options.fetch ?? globalThis.fetch;
    this.now = options.now ?? (() => new Date());
    this.minIntervalMs = options.minIntervalMs ?? 7000;
    if (!Number.isFinite(this.minIntervalMs) || this.minIntervalMs < 0)
      throw new RangeError('Invalid request interval');
    if (/[\r\n]/.test(this.apiKey))
      throw new ProviderUnauthorizedError(provider);
  }
  private decode<T>(
    schema: z.ZodType<T>,
    value: unknown,
    operation: FootballProviderOperation,
  ): T {
    const result = schema.safeParse(value);
    if (!result.success)
      throw new ProviderInvalidResponseError(provider, { operation });
    return result.data;
  }
  private async request(
    path: string,
    operation: FootballProviderOperation,
    options: ProviderRequestOptions,
    ttlMs: number,
    auth = true,
  ): Promise<unknown> {
    options.signal?.throwIfAborted();
    if (auth && !this.apiKey)
      throw new ProviderUnauthorizedError(provider, { operation });
    const cached = this.cache.get(path);
    if (cached && cached.expiresAt > this.now().getTime()) return cached.value;
    // One provider instance shares cache/throttle across all workspace jobs. No key in URL/log/error.
    const previous = this.gate;
    let release!: () => void;
    this.gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    try {
      await previous;
      options.signal?.throwIfAborted();
      const repeated = this.cache.get(path);
      if (repeated && repeated.expiresAt > this.now().getTime())
        return repeated.value;
      const delay = Math.max(0, this.nextRequestAt - this.now().getTime());
      if (delay)
        await new Promise<void>((resolve, reject) => {
          const signal = options.signal;
          const abort = () => {
            clearTimeout(timer);
            reject(signal?.reason);
          };
          const timer = setTimeout(() => {
            signal?.removeEventListener('abort', abort);
            resolve();
          }, delay);
          signal?.addEventListener('abort', abort, { once: true });
        });
      options.signal?.throwIfAborted();
      const signal = options.signal
        ? AbortSignal.any([options.signal, AbortSignal.timeout(8000)])
        : AbortSignal.timeout(8000);
      this.nextRequestAt = this.now().getTime() + this.minIntervalMs;
      const response = await this.fetcher(
        'https://api.football-data.org/v4' + path,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            ...(this.apiKey ? { 'X-Auth-Token': this.apiKey } : {}),
          },
          signal,
          redirect: 'error',
        },
      );
      if (response.status === 401 || response.status === 403)
        throw new ProviderUnauthorizedError(provider, { operation });
      const reset = Number(response.headers.get('X-RequestCounter-Reset'));
      const retry = response.headers.get('Retry-After');
      const retryMs =
        retry && /^\d+(\.\d+)?$/.test(retry)
          ? Number(retry) * 1000
          : retry && Number.isFinite(Date.parse(retry))
            ? Math.max(0, Date.parse(retry) - this.now().getTime())
            : 0;
      if (response.status === 429) {
        const wait = Math.max(
          60_000,
          retryMs,
          Number.isFinite(reset) ? reset * 1000 : 0,
        );
        this.nextRequestAt = this.now().getTime() + wait;
        throw new ProviderRateLimitError(provider, wait, { operation });
      }
      if (!response.ok)
        throw response.status >= 500
          ? new ProviderUnavailableError(provider, { operation })
          : new ProviderInvalidResponseError(provider, { operation });
      if (response.headers.get('X-RequestsAvailable') === '0')
        this.nextRequestAt =
          this.now().getTime() + Math.max(60_000, reset * 1000 || 0);
      const value: unknown = await response.json();
      this.cache.set(path, { value, expiresAt: this.now().getTime() + ttlMs });
      return value;
    } catch (error) {
      if (error instanceof FootballProviderError) throw error;
      if (
        options.signal?.aborted ||
        (error instanceof Error &&
          ['TimeoutError', 'AbortError'].includes(error.name))
      )
        throw new ProviderTimeoutError(provider, { operation });
      if (error instanceof SyntaxError)
        throw new ProviderInvalidResponseError(provider, { operation });
      throw new ProviderUnavailableError(provider, { operation });
    } finally {
      release();
    }
  }
  private page<T>(
    items: readonly T[],
    query: ProviderPagination,
    operation: FootballProviderOperation,
    options: ProviderRequestOptions,
    updated: (item: T) => string | null,
  ): FootballPage<T> {
    options.signal?.throwIfAborted();
    const limit = query.limit ?? 100;
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      (query.cursor != null && !/^(0|[1-9]\d*)$/.test(query.cursor))
    )
      throw new RangeError('Invalid pagination');
    const offset = Number(query.cursor ?? 0);
    if (!Number.isSafeInteger(offset))
      throw new RangeError('Invalid pagination');
    const page = items.slice(offset, offset + limit);
    const times = page.map(updated);
    const lastUpdatedAt =
      times.length && times.every((x) => x !== null)
        ? times.reduce((a, b) => (a! < b! ? a : b))
        : null;
    if (options.maxAgeMs !== undefined) {
      if (!Number.isFinite(options.maxAgeMs) || options.maxAgeMs < 0)
        throw new RangeError('Invalid freshness');
      if (
        !lastUpdatedAt ||
        this.now().getTime() - Date.parse(lastUpdatedAt) > options.maxAgeMs
      )
        throw new ProviderStaleDataError(
          provider,
          lastUpdatedAt,
          options.maxAgeMs,
          { operation },
        );
    }
    this.lastUpdatedAt = lastUpdatedAt;
    return {
      items: page,
      nextCursor: offset + limit < items.length ? String(offset + limit) : null,
      metadata: {
        provider,
        source: 'remote',
        fetchedAt: this.now().toISOString(),
        lastUpdatedAt,
      },
    };
  }
  private async catalog(options: ProviderRequestOptions = {}) {
    const body = await this.request(
      '/competitions',
      'listCompetitions',
      options,
      6 * 3600_000,
      false,
    );
    const rows = this.decode(
      z.object({ competitions: z.array(competitionSchema) }),
      body,
      'listCompetitions',
    ).competitions;
    // Deliberately target the free plan's coverage, not leagues that will fail with subscription errors.
    return rows.filter((x) => x.plan === 'TIER_ONE');
  }
  async listCompetitions(
    query: ProviderPagination = {},
    options: ProviderRequestOptions = {},
  ): Promise<FootballPage<FootballCompetition>> {
    const rows = (await this.catalog(options)).map((x) =>
      normalizeProviderRecord(
        footballCompetitionSchema,
        {
          provider,
          externalId: String(x.id),
          name: x.name,
          countryCode: null,
          providerLastUpdatedAt: timestamp(x.lastUpdated),
        },
        provider,
        'listCompetitions',
      ),
    );
    return this.page(
      rows,
      query,
      'listCompetitions',
      options,
      (x) => x.providerLastUpdatedAt,
    );
  }
  async listSeasons(
    query: SeasonsQuery,
    options: ProviderRequestOptions = {},
  ): Promise<FootballPage<FootballSeason>> {
    const competition = (await this.catalog(options)).find(
      (x) => String(x.id) === query.competitionExternalId,
    );
    const season = competition?.currentSeason;
    const rows = season
      ? [
          normalizeProviderRecord(
            footballSeasonSchema,
            {
              provider,
              externalId: season.startDate.slice(0, 4),
              competitionExternalId: query.competitionExternalId,
              name:
                season.startDate.slice(0, 4) + '/' + season.endDate.slice(0, 4),
              startsOn: season.startDate,
              endsOn: season.endDate,
              providerLastUpdatedAt: timestamp(competition?.lastUpdated),
            },
            provider,
            'listSeasons',
          ),
        ]
      : [];
    return this.page(
      rows,
      query,
      'listSeasons',
      options,
      (x) => x.providerLastUpdatedAt,
    );
  }
  private competitionId(value: string) {
    if (!/^[1-9]\d*$/.test(value)) throw new RangeError('Invalid competition');
    return encodeURIComponent(value);
  }
  private seasonQuery(value?: string) {
    if (value !== undefined && !/^\d{4}$/.test(value))
      throw new RangeError('Invalid season');
    return value ? '?season=' + value : '';
  }
  async listTeams(
    query: TeamsQuery,
    options: ProviderRequestOptions = {},
  ): Promise<FootballPage<FootballTeam>> {
    const path =
      '/competitions/' +
      this.competitionId(query.competitionExternalId) +
      '/teams' +
      this.seasonQuery(query.seasonExternalId);
    const body = this.decode(
      z.object({ season: seasonSchema, teams: z.array(teamSchema) }),
      await this.request(path, 'listTeams', options, 3600_000),
      'listTeams',
    );
    const rows: FootballTeam[] = [];
    for (const x of body.teams) {
      if (!x.id || !x.name) continue;
      const team = normalizeProviderRecord(
        footballTeamSchema,
        {
          provider,
          externalId: String(x.id),
          name: x.name,
          logoUrl: x.crest ?? null,
          providerLastUpdatedAt: timestamp(x.lastUpdated),
          participations: [
            {
              competitionExternalId: query.competitionExternalId,
              seasonExternalId: body.season.startDate.slice(0, 4),
            },
          ],
        },
        provider,
        'listTeams',
      );
      rows.push(team);
      this.logos.set(team.externalId, {
        provider,
        teamExternalId: team.externalId,
        logoUrl: team.logoUrl,
        providerLastUpdatedAt: team.providerLastUpdatedAt,
      });
    }
    return this.page(
      rows,
      query,
      'listTeams',
      options,
      (x) => x.providerLastUpdatedAt,
    );
  }
  async listFixtures(
    query: FixturesQuery = {},
    options: ProviderRequestOptions = {},
  ): Promise<FootballPage<FootballFixture>> {
    for (const date of [query.from, query.to]) {
      if (date && !z.iso.datetime({ offset: true }).safeParse(date).success)
        throw new RangeError('Invalid date filter');
    }
    if (query.from && query.to && Date.parse(query.from) > Date.parse(query.to))
      throw new RangeError('Invalid date range');
    let path = query.competitionExternalId
      ? '/competitions/' +
        this.competitionId(query.competitionExternalId) +
        '/matches'
      : '/matches';
    path += this.seasonQuery(query.seasonExternalId);
    const body = this.decode(
      z.object({ matches: z.array(z.unknown()) }),
      await this.request(path, 'listFixtures', options, 60_000),
      'listFixtures',
    );
    const rows = body.matches
      .map(normalizeFootballDataMatch)
      .filter((x): x is FootballFixture => x !== null)
      .filter(
        (x) =>
          (!query.teamExternalId ||
            [x.homeTeamExternalId, x.awayTeamExternalId].includes(
              query.teamExternalId,
            )) &&
          (!query.from || Date.parse(x.matchDate) >= Date.parse(query.from)) &&
          (!query.to || Date.parse(x.matchDate) < Date.parse(query.to)),
      );
    return this.page(
      rows,
      query,
      'listFixtures',
      options,
      (x) => x.providerLastUpdatedAt,
    );
  }
  private async scores(
    query: FixturesQuery,
    options: ProviderRequestOptions,
    live: boolean,
  ): Promise<FootballPage<FootballScoreUpdate>> {
    // Filter before pagination; live/final reuse the fixtures cache to avoid duplicate upstream requests.
    const all: FootballFixture[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.listFixtures(
        { ...query, limit: 100, ...(cursor ? { cursor } : { cursor: '0' }) },
        { ...(options.signal ? { signal: options.signal } : {}) },
      );
      all.push(...page.items);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    const rows = all
      .filter((x) => x.matchStatus === (live ? 'live' : 'finished'))
      .map((x) => ({
        provider,
        fixtureExternalId: x.externalId,
        matchStatus: x.matchStatus,
        providerPeriod: x.providerPeriod,
        minute: x.minute,
        rawScore: x.rawScore,
        regulationScore: x.regulationScore,
        regulationTimeComplete: x.regulationTimeComplete,
        isExtraTime: x.isExtraTime,
        isPenaltyShootout: x.isPenaltyShootout,
        resultConfidence: x.resultConfidence,
        providerLastUpdatedAt: x.providerLastUpdatedAt,
      }));
    return this.page(
      rows,
      query,
      live ? 'getLiveScores' : 'getFinalScores',
      options,
      (x) => x.providerLastUpdatedAt,
    );
  }
  getLiveScores(
    query: FixturesQuery = {},
    options: ProviderRequestOptions = {},
  ) {
    return this.scores(query, options, true);
  }
  getFinalScores(
    query: FixturesQuery = {},
    options: ProviderRequestOptions = {},
  ) {
    return this.scores(query, options, false);
  }
  async getTeamLogos(
    query: TeamLogosQuery,
    options: ProviderRequestOptions = {},
  ): Promise<FootballPage<FootballTeamLogo>> {
    const rows = query.teamExternalIds
      .map((id) => this.logos.get(id))
      .filter((x): x is FootballTeamLogo => x !== undefined);
    return this.page(
      rows,
      query,
      'getTeamLogos',
      options,
      (x) => x.providerLastUpdatedAt,
    );
  }
  async getLastUpdatedTime(options: ProviderRequestOptions = {}) {
    options.signal?.throwIfAborted();
    return {
      lastUpdatedAt: this.lastUpdatedAt,
      metadata: {
        provider,
        source: 'remote' as const,
        fetchedAt: this.now().toISOString(),
        lastUpdatedAt: this.lastUpdatedAt,
      },
    };
  }
}
