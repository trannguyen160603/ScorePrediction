import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as contracts from '../src/domain.js';

const fixture = JSON.parse(
  readFileSync(new URL('../fixtures/domain.json', import.meta.url), 'utf8'),
);
const schemas = {
  workspace: contracts.workspaceDTOSchema,
  adminProfile: contracts.adminProfileDTOSchema,
  membership: contracts.membershipDTOSchema,
  league: contracts.leagueDTOSchema,
  team: contracts.teamDTOSchema,
  match: contracts.matchDTOSchema,
  scoreOdd: contracts.scoreOddDTOSchema,
  player: contracts.playerDTOSchema,
  betEntry: contracts.betEntryDTOSchema,
  auditEvent: contracts.auditEventDTOSchema,
  dailyReportExport: contracts.dailyReportExportDTOSchema,
  syncJob: contracts.syncJobDTOSchema,
  sessionInfo: contracts.sessionInfoDTOSchema,
};
describe('domain wire contracts shared with Swift', () => {
  for (const [name, schema] of Object.entries(schemas)) {
    it(`${name}: validates the exact shared fixture and rejects unknown/private fields`, () => {
      expect(schema.parse(fixture[name])).toEqual(fixture[name]);
      expect(
        schema.safeParse({ ...fixture[name], passwordHash: 'not-public' })
          .success,
      ).toBe(false);
    });
  }
  it('preserves Int64.max as a string and refuses lossy JSON numbers or malformed integers', () => {
    expect(contracts.betEntryDTOSchema.parse(fixture.betEntry).coins).toBe(
      '9223372036854775807',
    );
    for (const value of [
      Number('9223372036854775807'),
      '9223372036854775808',
      '-1',
      '01',
      '1.5',
      '+1',
    ]) {
      expect(contracts.int64Schema.safeParse(value).success).toBe(false);
    }
    expect(contracts.positiveInt64Schema.safeParse('0').success).toBe(false);
  });
  it('validates provider identity pairs and exact/other score shapes', () => {
    const input = {
      leagueId: null,
      homeTeamId: null,
      awayTeamId: null,
      homeTeam: 'Home',
      awayTeam: 'Away',
      matchDate: '2026-12-07T12:00:00.000Z',
      provider: 'test',
      externalId: null,
    };
    expect(contracts.createMatchInputSchema.safeParse(input).success).toBe(
      false,
    );
    expect(
      contracts.createMatchInputSchema.safeParse({ ...input, provider: null })
        .success,
    ).toBe(true);
    expect(
      contracts.scoreOddDTOSchema.safeParse({
        ...fixture.scoreOdd,
        isOtherScore: true,
      }).success,
    ).toBe(false);
    expect(
      contracts.scoreOddDTOSchema.safeParse({
        ...fixture.scoreOdd,
        isOtherScore: true,
        homeScore: null,
        awayScore: null,
      }).success,
    ).toBe(true);
    expect(
      contracts.scoreOddDTOSchema.safeParse({
        ...fixture.scoreOdd,
        multiplierScale: 1000,
      }).success,
    ).toBe(false);
  });
  it('validates pagination/date range, timezone and optimistic locking requests', () => {
    expect(contracts.matchListQuerySchema.parse({}).limit).toBe(50);
    expect(
      contracts.updateMatchNotesInputSchema.safeParse({
        notes: null,
        expectedVersion: 2147483648,
      }).success,
    ).toBe(false);
    expect(
      contracts.matchListQuerySchema.safeParse({ limit: 101 }).success,
    ).toBe(false);
    expect(
      contracts.matchListQuerySchema.safeParse({
        from: '2026-12-08T00:00:00Z',
        to: '2026-12-07T00:00:00Z',
      }).success,
    ).toBe(false);
    expect(
      contracts.dailyReportExportDTOSchema.safeParse({
        ...fixture.dailyReportExport,
        timezone: 'Invalid/Zone',
      }).success,
    ).toBe(false);
    expect(
      contracts.updateMatchNotesInputSchema.safeParse({
        notes: null,
        expectedVersion: 0,
      }).success,
    ).toBe(false);
  });
  it('does not trust client-supplied workspace, author or multiplier snapshots', () => {
    const valid = {
      playerId: fixture.betEntry.playerId,
      scoreOddId: fixture.betEntry.scoreOddId,
      coins: '100',
      note: null,
    };
    expect(contracts.createBetEntryInputSchema.parse(valid)).toEqual(valid);
    for (const field of [
      'workspaceId',
      'createdByAdminId',
      'multiplierSnapshot',
    ]) {
      expect(
        contracts.createBetEntryInputSchema.safeParse({
          ...valid,
          [field]: fixture.betEntry[field],
        }).success,
      ).toBe(false);
    }
  });
});
