import type {
  FootballCompetition,
  FootballFixture,
  FootballLastUpdated,
  FootballPage,
  FootballScoreUpdate,
  FootballSeason,
  FootballTeam,
  FootballTeamLogo,
} from '@scoreprediction/domain';

export const footballProviderOperations = [
  'listCompetitions',
  'listSeasons',
  'listTeams',
  'listFixtures',
  'getLiveScores',
  'getFinalScores',
  'getTeamLogos',
  'getLastUpdatedTime',
] as const;
export type FootballProviderOperation =
  (typeof footballProviderOperations)[number];
export type FootballProviderCapabilities = Readonly<
  Record<FootballProviderOperation, boolean>
>;

export interface ProviderRequestOptions {
  readonly signal?: AbortSignal;
  // If specified, reject unknown/older source timestamps. Omit to accept any age.
  readonly maxAgeMs?: number;
}
export interface ProviderPagination {
  readonly cursor?: string;
  readonly limit?: number; // 1..100; adapters own their opaque cursor format
}
export interface SeasonsQuery extends ProviderPagination {
  readonly competitionExternalId: string;
}
export interface TeamsQuery extends SeasonsQuery {
  readonly seasonExternalId?: string;
}
export interface FixturesQuery extends ProviderPagination {
  readonly competitionExternalId?: string;
  readonly seasonExternalId?: string;
  readonly teamExternalId?: string;
  readonly from?: string; // inclusive UTC kickoff
  readonly to?: string; // exclusive UTC kickoff
}
export interface TeamLogosQuery extends ProviderPagination {
  readonly teamExternalIds: readonly string[];
}

export interface FootballDataProvider {
  readonly id: string;
  readonly capabilities: FootballProviderCapabilities;
  listCompetitions(
    query?: ProviderPagination,
    options?: ProviderRequestOptions,
  ): Promise<FootballPage<FootballCompetition>>;
  listSeasons(
    query: SeasonsQuery,
    options?: ProviderRequestOptions,
  ): Promise<FootballPage<FootballSeason>>;
  listTeams(
    query: TeamsQuery,
    options?: ProviderRequestOptions,
  ): Promise<FootballPage<FootballTeam>>;
  listFixtures(
    query?: FixturesQuery,
    options?: ProviderRequestOptions,
  ): Promise<FootballPage<FootballFixture>>;
  getLiveScores(
    query?: FixturesQuery,
    options?: ProviderRequestOptions,
  ): Promise<FootballPage<FootballScoreUpdate>>;
  getFinalScores(
    query?: FixturesQuery,
    options?: ProviderRequestOptions,
  ): Promise<FootballPage<FootballScoreUpdate>>;
  getTeamLogos(
    query: TeamLogosQuery,
    options?: ProviderRequestOptions,
  ): Promise<FootballPage<FootballTeamLogo>>;
  getLastUpdatedTime(
    options?: ProviderRequestOptions,
  ): Promise<FootballLastUpdated>;
}
