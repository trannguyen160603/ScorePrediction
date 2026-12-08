// Provider-neutral football values. No SDK, HTTP, database or workspace dependency.
export type FootballMatchStatus =
  'upcoming' | 'live' | 'finished' | 'postponed' | 'cancelled';
export type FootballPeriod =
  'notStarted' | 'firstHalf' | 'halftime' | 'secondHalf' | 'finished';

export interface FootballExternalRecord {
  readonly provider: string;
  readonly externalId: string;
  readonly providerLastUpdatedAt: string | null; // ISO 8601 UTC
}
export interface FootballCompetition extends FootballExternalRecord {
  readonly name: string;
  readonly countryCode: string | null;
}
export interface FootballSeason extends FootballExternalRecord {
  readonly competitionExternalId: string;
  readonly name: string;
  readonly startsOn: string; // YYYY-MM-DD
  readonly endsOn: string;
}
export interface FootballTeamParticipation {
  readonly competitionExternalId: string;
  readonly seasonExternalId: string | null;
}
export interface FootballTeam extends FootballExternalRecord {
  readonly name: string;
  readonly participations: readonly FootballTeamParticipation[];
  readonly logoUrl: string | null;
}
export interface FootballScore {
  readonly home: number;
  readonly away: number;
}
export interface FootballResultState {
  readonly matchStatus: FootballMatchStatus;
  readonly providerPeriod: FootballPeriod;
  readonly minute: number | null;
  readonly rawScore: FootballScore | null;
  readonly regulationScore: FootballScore | null;
  readonly regulationTimeComplete: boolean;
  readonly isExtraTime: boolean;
  readonly isPenaltyShootout: boolean;
  readonly resultConfidence: number | null;
}
export interface FootballFixture
  extends FootballExternalRecord, FootballResultState {
  readonly competitionExternalId: string;
  readonly seasonExternalId: string | null;
  readonly homeTeamExternalId: string;
  readonly awayTeamExternalId: string;
  readonly homeTeam: string;
  readonly awayTeam: string;
  readonly matchDate: string; // ISO 8601 UTC
}
export interface FootballScoreUpdate extends FootballResultState {
  readonly provider: string;
  readonly fixtureExternalId: string;
  readonly providerLastUpdatedAt: string | null;
}
export interface FootballTeamLogo {
  readonly provider: string;
  readonly teamExternalId: string;
  readonly logoUrl: string | null;
  readonly providerLastUpdatedAt: string | null;
}
export interface FootballSnapshotMetadata {
  readonly provider: string;
  readonly source: 'mock' | 'remote';
  readonly fetchedAt: string;
  readonly lastUpdatedAt: string | null;
}
export interface FootballPage<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
  readonly metadata: FootballSnapshotMetadata;
}
export interface FootballLastUpdated {
  readonly lastUpdatedAt: string | null;
  readonly metadata: FootballSnapshotMetadata;
}
