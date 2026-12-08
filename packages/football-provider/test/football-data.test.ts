import { describe, expect, it, vi } from 'vitest';
import {
  FootballDataProviderAdapter,
  normalizeFootballDataMatch,
  ProviderInvalidResponseError,
  ProviderRateLimitError,
  ProviderUnauthorizedError,
  ProviderStaleDataError,
  createFootballDataProvider,
} from '../src/index.js';

const stamp = '2026-12-07T12:00:00Z';
const season = { id: 100, startDate: '2026-08-01', endDate: '2027-05-31' };
const competition = {
  id: 2021,
  name: 'Premier League',
  plan: 'TIER_ONE',
  lastUpdated: stamp,
  currentSeason: season,
};
const fixture = {
  id: 10,
  competition: { id: 2021 },
  season,
  utcDate: stamp,
  lastUpdated: stamp,
  status: 'FINISHED',
  minute: 90,
  homeTeam: { id: 1, name: 'Home', crest: null },
  awayTeam: { id: 2, name: 'Away', crest: null },
  score: {
    duration: 'REGULAR',
    fullTime: { home: 2, away: 1 },
    halfTime: { home: 0, away: 0 },
  },
};
const now = () => new Date('2026-12-07T12:01:00Z');
function provider(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response(JSON.stringify(body), { status, headers }));
  return {
    adapter: new FootballDataProviderAdapter({
      apiKey: 'private-test-token',
      fetch: fetcher,
      minIntervalMs: 0,
      now,
    }),
    fetcher,
  };
}
describe('football-data.org normalization', () => {
  it('maps a verified regular-time finish and stable identities', () => {
    const row = normalizeFootballDataMatch(fixture)!;
    expect(row).toMatchObject({
      provider: 'football-data',
      externalId: '10',
      competitionExternalId: '2021',
      seasonExternalId: '2026',
      matchStatus: 'finished',
      providerPeriod: 'finished',
      regulationScore: { home: 2, away: 1 },
      regulationTimeComplete: true,
      resultConfidence: 1,
    });
  });
  it('never conflates extra-time or penalty totals with regulation time', () => {
    for (const duration of ['EXTRA_TIME', 'PENALTY_SHOOTOUT']) {
      const input = {
        ...fixture,
        score: {
          ...fixture.score,
          duration,
          fullTime: { home: 7, away: 6 },
          regularTime: { home: 1, away: 1 },
        },
      };
      expect(normalizeFootballDataMatch(input)).toMatchObject({
        regulationScore: { home: 1, away: 1 },
        rawScore: { home: 7, away: 6 },
        isExtraTime: true,
        regulationTimeComplete: true,
      });
      const { regularTime: _omitted, ...withoutRegulation } = input.score;
      void _omitted;
      expect(
        normalizeFootballDataMatch({ ...input, score: withoutRegulation }),
      ).toMatchObject({
        regulationScore: null,
        regulationTimeComplete: false,
        resultConfidence: null,
      });
    }
  });
  it('does not infer a final result for a running, awarded or incomplete fixture', () => {
    for (const status of ['IN_PLAY', 'PAUSED', 'AWARDED'])
      expect(
        normalizeFootballDataMatch({ ...fixture, status })
          ?.regulationTimeComplete,
      ).toBe(false);
    expect(
      normalizeFootballDataMatch({
        ...fixture,
        score: { ...fixture.score, fullTime: { home: null, away: null } },
      })?.regulationScore,
    ).toBeNull();
    expect(
      normalizeFootballDataMatch({
        ...fixture,
        score: { fullTime: fixture.score.fullTime },
      })?.regulationTimeComplete,
    ).toBe(false);
  });
  it('maps status safely and skips unknown knockout participants', () => {
    expect(
      normalizeFootballDataMatch({ ...fixture, status: 'SUSPENDED' })
        ?.matchStatus,
    ).toBe('postponed');
    expect(
      normalizeFootballDataMatch({ ...fixture, status: 'PAUSED' })
        ?.providerPeriod,
    ).toBe('halftime');
    expect(
      normalizeFootballDataMatch({
        ...fixture,
        homeTeam: { id: null, name: null },
      }),
    ).toBeNull();
    expect(() =>
      normalizeFootballDataMatch({ ...fixture, status: 'UNRECOGNIZED' }),
    ).toThrow(ProviderInvalidResponseError);
  });
});
describe('football-data.org transport and pagination', () => {
  it('registers a real factory without a silent mock fallback', () => {
    expect(createFootballDataProvider('football-data').id).toBe(
      'football-data',
    );
  });
  it('uses the auth header, fixed HTTPS host, free coverage and cached catalog', async () => {
    const { adapter, fetcher } = provider({
      competitions: [
        competition,
        { ...competition, id: 99, plan: 'TIER_FOUR' },
      ],
    });
    const page = await adapter.listCompetitions();
    expect(page.items).toHaveLength(1);
    expect(page.metadata.source).toBe('remote');
    await adapter.listSeasons({ competitionExternalId: '2021' });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      'https://api.football-data.org/v4/competitions',
    );
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({
      headers: { 'X-Auth-Token': 'private-test-token' },
      redirect: 'error',
    });
  });
  it('filters dates as instants and paginates without losing or duplicating matches', async () => {
    const { adapter, fetcher } = provider({
      matches: [
        fixture,
        { ...fixture, id: 11 },
        { ...fixture, id: 12, utcDate: '2026-12-08T12:00:00Z' },
      ],
    });
    const first = await adapter.listFixtures({
      competitionExternalId: '2021',
      from: stamp,
      to: '2026-12-08T00:00:00Z',
      limit: 1,
    });
    const next = await adapter.listFixtures({
      competitionExternalId: '2021',
      from: stamp,
      to: '2026-12-08T00:00:00Z',
      limit: 1,
      cursor: first.nextCursor!,
    });
    expect([first.items[0]?.externalId, next.items[0]?.externalId]).toEqual([
      '10',
      '11',
    ]);
    expect(next.nextCursor).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('filters live/final before pagination and reuses the same upstream fixture request', async () => {
    const { adapter, fetcher } = provider({
      matches: [
        fixture,
        { ...fixture, id: 11, status: 'IN_PLAY' },
        { ...fixture, id: 12 },
      ],
    });
    expect(
      (
        await adapter.getLiveScores({ competitionExternalId: '2021' })
      ).items.map((x) => x.fixtureExternalId),
    ).toEqual(['11']);
    const a = await adapter.getFinalScores({
      competitionExternalId: '2021',
      limit: 1,
    });
    const b = await adapter.getFinalScores({
      competitionExternalId: '2021',
      limit: 1,
      cursor: a.nextCursor!,
    });
    expect([
      a.items[0]?.fixtureExternalId,
      b.items[0]?.fixtureExternalId,
    ]).toEqual(['10', '12']);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('returns source timestamps unchanged and warns about stale/unknown source data', async () => {
    const { adapter } = provider({
      matches: [{ ...fixture, lastUpdated: '2020-01-01T00:00:00Z' }],
    });
    expect((await adapter.listFixtures()).metadata.lastUpdatedAt).toBe(
      '2020-01-01T00:00:00.000Z',
    );
    await expect(
      adapter.listFixtures({}, { maxAgeMs: 60_000 }),
    ).rejects.toBeInstanceOf(ProviderStaleDataError);
  });
  it('requires credentials for matches but permits public league catalog', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ competitions: [competition] })),
      );
    const adapter = new FootballDataProviderAdapter({
      fetch: fetcher,
      minIntervalMs: 0,
    });
    await adapter.listCompetitions();
    await expect(adapter.listFixtures()).rejects.toBeInstanceOf(
      ProviderUnauthorizedError,
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('maps access/rate-limit/invalid response without exposing tokens or upstream bodies', async () => {
    const denied = provider({ message: 'private-test-token' }, 403).adapter;
    try {
      await denied.listFixtures();
      expect.fail('Expected access error');
    } catch (e) {
      expect(e).toBeInstanceOf(ProviderUnauthorizedError);
      expect(String(e)).not.toContain('private-test-token');
    }
    await expect(
      provider({}, 429, { 'Retry-After': '120' }).adapter.listFixtures(),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfterMs: 120_000 });
    expect(ProviderRateLimitError).toBeDefined();
    await expect(
      provider({ unexpected: true }).adapter.listFixtures(),
    ).rejects.toBeInstanceOf(ProviderInvalidResponseError);
  });
  it('reads logos from previously fetched teams without an extra API call', async () => {
    const { adapter, fetcher } = provider({
      season,
      teams: [
        {
          id: 1,
          name: 'Home',
          crest: 'https://example.com/1.png',
          lastUpdated: stamp,
        },
      ],
    });
    await adapter.listTeams({ competitionExternalId: '2021' });
    expect(
      (await adapter.getTeamLogos({ teamExternalIds: ['1'] })).items[0]
        ?.logoUrl,
    ).toBe('https://example.com/1.png');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
