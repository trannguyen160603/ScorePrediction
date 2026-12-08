import { z } from 'zod';
import * as domain from './domain.js';
import * as operations from './operations.js';
import * as lifecycle from './lifecycle.js';
import {
  workspaceDTOSchema,
  adminProfileDTOSchema,
  membershipDTOSchema,
  leagueDTOSchema,
  teamDTOSchema,
  matchDTOSchema,
  scoreOddDTOSchema,
  playerDTOSchema,
  betEntryDTOSchema,
  auditEventDTOSchema,
  dailyReportExportDTOSchema,
  syncJobDTOSchema,
  sessionInfoDTOSchema,
  createMatchInputSchema,
  updateMatchNotesInputSchema,
  matchListQuerySchema,
  matchListResponseSchema,
  versionConflictSchema,
} from './domain.js';

const schemas = {
  WorkspaceDTO: workspaceDTOSchema,
  AdminProfileDTO: adminProfileDTOSchema,
  MembershipDTO: membershipDTOSchema,
  LeagueDTO: leagueDTOSchema,
  TeamDTO: teamDTOSchema,
  MatchDTO: matchDTOSchema,
  ScoreOddDTO: scoreOddDTOSchema,
  PlayerDTO: playerDTOSchema,
  BetEntryDTO: betEntryDTOSchema,
  AuditEventDTO: auditEventDTOSchema,
  DailyReportExportDTO: dailyReportExportDTOSchema,
  SyncJobDTO: syncJobDTOSchema,
  SessionInfoDTO: sessionInfoDTOSchema,
  CreateMatchInput: createMatchInputSchema,
  UpdateMatchNotesInput: updateMatchNotesInputSchema,
  MatchListQuery: matchListQuerySchema,
  MatchListResponse: matchListResponseSchema,
  MatchVersionConflict: versionConflictSchema,
};

export function domainOpenAPISchemas(): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const requests = {
    SettlementResultInput: lifecycle.resultInputSchema,
    SettlementInput: lifecycle.settlementInputSchema,
    ReopenInput: lifecycle.reopenInputSchema,
    OddsImportInput: lifecycle.oddsImportInputSchema,
    ReportInput: lifecycle.reportInputSchema,
    StatisticsQuery: lifecycle.statisticsQuerySchema,
    SettlementPreview: lifecycle.settlementPreviewResponseSchema,
    StatisticsResponse: lifecycle.statisticsResponseSchema,
    FollowInput: operations.followInputSchema,
    TemplateInput: operations.templateInputSchema,
    BettingInput: operations.bettingInputSchema,
    VersionInput: operations.versionInputSchema,
    FixtureQuery: operations.fixtureQuerySchema,
    SyncRequestInput: operations.syncRequestSchema,
    UpdateFixtureInput: operations.updateFixtureInputSchema,
    CreateLeagueInput: domain.createLeagueInputSchema,
    UpdateLeagueInput: domain.updateLeagueInputSchema,
    CreateTeamInput: domain.createTeamInputSchema,
    UpdateTeamInput: domain.updateTeamInputSchema,
    CreatePlayerInput: domain.createPlayerInputSchema,
    UpdatePlayerInput: domain.updatePlayerInputSchema,
    CreateScoreOddInput: domain.createScoreOddInputSchema,
    UpdateScoreOddInput: domain.updateScoreOddInputSchema,
    CreateBetEntryInput: domain.createBetEntryInputSchema,
    UpdateBetEntryInput: domain.updateBetEntryInputSchema,
    CreateDailyReportInput: domain.createDailyReportInputSchema,
    CreateSyncJobInput: domain.createSyncJobInputSchema,
  };
  for (const [name, schema] of Object.entries({ ...schemas, ...requests })) {
    const raw = z.toJSONSchema(schema, {
      target: 'openapi-3.0',
      io: name.endsWith('Input') || name.endsWith('Query') ? 'input' : 'output',
    });
    // Zod emits local JSON pointers/definitions. Components are embedded in a larger
    // OpenAPI document, so all local references need component-qualified pointers.
    const candidate = raw.definitions ?? raw.$defs ?? {};
    const definitions: Record<string, unknown> =
      typeof candidate === 'object' && candidate !== null
        ? (candidate as Record<string, unknown>)
        : {};
    const rewrite = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(rewrite);
      if (value && typeof value === 'object') {
        return Object.fromEntries(
          Object.entries(value)
            .filter(
              ([key]) => !['$schema', '$defs', 'definitions'].includes(key),
            )
            .map(([key, item]) => {
              if (
                key === '$ref' &&
                typeof item === 'string' &&
                item.startsWith('#')
              ) {
                const prefix = item.startsWith('#/$defs/')
                  ? '#/$defs/'
                  : item.startsWith('#/definitions/')
                    ? '#/definitions/'
                    : null;
                if (prefix)
                  return [
                    key,
                    `#/components/schemas/${name}__${item.slice(prefix.length)}`,
                  ];
                return [key, `#/components/schemas/${name}${item.slice(1)}`];
              }
              return [key, rewrite(item)];
            }),
        );
      }
      return value;
    };
    result[name] = {
      ...(rewrite(raw) as object),
      description:
        'Shared DTO/input component. Int64 amounts are decimal strings, timestamps are UTC, and id is the server UUID.',
    };
    for (const [definition, value] of Object.entries(definitions))
      result[`${name}__${definition}`] = rewrite(value);
  }
  return result;
}
