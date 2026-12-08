import type {
  FootballCompetition,
  FootballFixture,
  FootballSeason,
  FootballTeam,
} from '@scoreprediction/domain';

export interface MockFootballDataset {
  readonly lastUpdatedAt: string | null;
  readonly competitions: readonly FootballCompetition[];
  readonly seasons: readonly FootballSeason[];
  readonly teams: readonly FootballTeam[];
  readonly fixtures: readonly FootballFixture[];
}

const provider = 'mock';
const providerLastUpdatedAt = '2026-12-07T00:00:00.000Z';
const competitionExternalId = 'mock-cup';
const seasonExternalId = '2026';
const identity = { provider, providerLastUpdatedAt };
const commonFixture = {
  ...identity,
  competitionExternalId,
  seasonExternalId,
  homeTeamExternalId: 'mock-home',
  awayTeamExternalId: 'mock-away',
  homeTeam: 'Mock Home',
  awayTeam: 'Mock Away',
  minute: null,
  rawScore: null,
  regulationScore: null,
  regulationTimeComplete: false,
  isExtraTime: false,
  isPenaltyShootout: false,
  resultConfidence: null,
} as const;

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

// Deterministic examples only. Never seed this data or present it as live provider data.
export const mockFootballDataset: MockFootballDataset = freeze({
  lastUpdatedAt: providerLastUpdatedAt,
  competitions: [
    {
      ...identity,
      externalId: competitionExternalId,
      name: 'Mock Cup',
      countryCode: null,
    },
  ],
  seasons: [
    {
      ...identity,
      externalId: seasonExternalId,
      competitionExternalId,
      name: '2026',
      startsOn: '2026-01-01',
      endsOn: '2026-12-31',
    },
  ],
  teams: [
    {
      ...identity,
      externalId: 'mock-home',
      name: 'Mock Home',
      participations: [{ competitionExternalId, seasonExternalId }],
      logoUrl: null,
    },
    {
      ...identity,
      externalId: 'mock-away',
      name: 'Mock Away',
      participations: [{ competitionExternalId, seasonExternalId }],
      logoUrl: null,
    },
  ],
  fixtures: [
    {
      ...commonFixture,
      externalId: 'mock-upcoming',
      matchDate: '2026-12-08T13:00:00.000Z',
      matchStatus: 'upcoming',
      providerPeriod: 'notStarted',
    },
    {
      ...commonFixture,
      externalId: 'mock-live',
      matchDate: '2026-12-06T23:05:00.000Z',
      matchStatus: 'live',
      providerPeriod: 'secondHalf',
      minute: 55,
      rawScore: { home: 1, away: 0 },
    },
    // After extra time the raw total is 3-2; regulation was 1-1. Do not conflate them.
    {
      ...commonFixture,
      externalId: 'mock-finished',
      matchDate: '2026-12-06T13:00:00.000Z',
      matchStatus: 'finished',
      providerPeriod: 'finished',
      rawScore: { home: 3, away: 2 },
      regulationScore: { home: 1, away: 1 },
      regulationTimeComplete: true,
      isExtraTime: true,
      resultConfidence: 1,
    },
  ],
});
