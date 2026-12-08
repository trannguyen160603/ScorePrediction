import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';
import { log, error } from 'node:console';
import { parse, stringify } from 'yaml';
import { domainOpenAPISchemas } from '../packages/contracts/dist/src/openapi-domain.js';

const path = new URL('../docs/openapi.yaml', import.meta.url);
const document = parse(readFileSync(path, 'utf8'));
const generated = domainOpenAPISchemas();
if (process.argv.includes('--write')) {
  document.info.version = '0.13.0';
  document.info.description =
    'Steps 1–13 implemented: auth, workspaces, football sync, matches, score odds, players and bets. All domain endpoints are scoped by workspaceId. Writes require Idempotency-Key and updates require expectedVersion. Settlement, dashboard/leaderboard, reports and reviewed OCR odds imports are implemented. Int64 amounts are decimal strings.';
  Object.assign(document.components.schemas, generated);
  // Existing auth workspace summaries also return the additive metadata columns.
  document.components.schemas.Workspace = {
    ...generated.WorkspaceDTO,
    properties: {
      ...generated.WorkspaceDTO.properties,
      role: { type: 'string', enum: ['owner', 'admin', 'viewer'] },
    },
    required: [...generated.WorkspaceDTO.required, 'role'],
  };
  for (const [route, methods] of Object.entries(operationPaths()))
    document.paths[route] = methods;
  writeFileSync(path, stringify(document));
} else {
  const failures = Object.entries(generated).filter(
    ([key, value]) =>
      JSON.stringify(document.components.schemas[key]) !==
      JSON.stringify(value),
  );
  for (const [route, methods] of Object.entries(operationPaths())) {
    if (JSON.stringify(document.paths[route]) !== JSON.stringify(methods))
      failures.push([route]);
  }
  if (failures.length) {
    error(
      `OpenAPI DTOs are out of date: ${failures.map(([name]) => name).join(', ')}. Run pnpm openapi:generate.`,
    );
    process.exitCode = 1;
  }
}
// Resolve every schema $ref, including recursive JSON-value references.
function visit(value) {
  if (Array.isArray(value)) {
    value.forEach(visit);
    return;
  }
  if (!value || typeof value !== 'object') return;
  if (typeof value.$ref === 'string' && value.$ref.startsWith('#/')) {
    let target = document;
    for (const part of value.$ref.slice(2).split('/'))
      target = target?.[part.replaceAll('~1', '/').replaceAll('~0', '~')];
    if (!target) throw new Error(`Unresolved OpenAPI reference: ${value.$ref}`);
  }
  Object.values(value).forEach(visit);
}
visit(document);
if (!process.exitCode)
  log(
    `OpenAPI verified: ${Object.keys(generated).length} generated components; all references resolve.`,
  );

function operationPaths() {
  const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
  const parameter = (name, where, schema, required = true) => ({
    name,
    in: where,
    required,
    schema,
  });
  const json = (schema) => ({ 'application/json': { schema } });
  const array = (name) => ({ type: 'array', items: ref(name) });
  const result = {};
  const routes = [
    [
      'post',
      '/matches/{id}/settlement-preview',
      'SettlementResultInput',
      ref('SettlementPreview'),
    ],
    [
      'post',
      '/matches/{id}/settle',
      'SettlementInput',
      {
        type: 'object',
        properties: {
          match: ref('MatchDTO'),
          settlement: ref('SettlementPreview'),
        },
      },
    ],
    ['post', '/matches/{id}/reopen', 'ReopenInput', ref('MatchDTO')],
    [
      'post',
      '/matches/{id}/score-odds/import',
      'OddsImportInput',
      {
        type: 'object',
        properties: {
          odds: array('ScoreOddDTO'),
          gridRevision: { type: 'string' },
        },
      },
    ],
    ['get', '/dashboard', null, ref('StatisticsResponse')],
    [
      'get',
      '/leaderboard',
      null,
      {
        type: 'object',
        properties: {
          timezone: { type: 'string' },
          from: { type: 'string', nullable: true },
          to: { type: 'string', nullable: true },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                playerId: { type: 'string', format: 'uuid' },
                name: { type: 'string' },
                wonMatches: { type: 'integer' },
                totalMatches: { type: 'integer' },
                payout: { type: 'string' },
                winRate: { type: 'number' },
              },
            },
          },
        },
      },
    ],
    ['post', '/reports/daily', 'ReportInput', ref('DailyReportExportDTO')],
    ['get', '/reports', null, array('DailyReportExportDTO')],
    [
      'get',
      '/reports/{id}/download',
      null,
      { type: 'string', format: 'binary' },
    ],
    ['get', '/leagues', null, array('LeagueDTO')],
    ['post', '/leagues', 'CreateLeagueInput', ref('LeagueDTO')],
    ['patch', '/leagues/{id}', 'UpdateLeagueInput', ref('LeagueDTO')],
    ['post', '/leagues/{id}/follow', 'FollowInput', ref('LeagueDTO')],
    ['get', '/teams', null, array('TeamDTO')],
    [
      'get',
      '/matches',
      null,
      {
        type: 'object',
        required: ['items', 'followedMatchIds', 'nextCursor'],
        properties: {
          items: array('MatchDTO'),
          followedMatchIds: {
            type: 'array',
            items: { type: 'string', format: 'uuid' },
          },
          nextCursor: { type: 'string', format: 'uuid', nullable: true },
        },
      },
    ],
    ['post', '/matches', 'CreateMatchInput', ref('MatchDTO')],
    ['patch', '/matches/{id}', 'UpdateFixtureInput', ref('MatchDTO')],
    ['post', '/matches/{id}/follow', 'FollowInput', ref('MatchDTO')],
    ['patch', '/matches/{id}/betting-status', 'BettingInput', ref('MatchDTO')],
    [
      'get',
      '/matches/{id}',
      null,
      {
        type: 'object',
        required: ['match', 'odds', 'bets', 'players', 'sync', 'isFollowed'],
        properties: {
          match: ref('MatchDTO'),
          odds: array('ScoreOddDTO'),
          bets: array('BetEntryDTO'),
          players: array('PlayerDTO'),
          isFollowed: { type: 'boolean' },
          sync: {
            type: 'object',
            properties: {
              status: {
                type: 'string',
                enum: ['never', 'ok', 'stale', 'error'],
              },
              lastSyncAt: {
                type: 'string',
                format: 'date-time',
                nullable: true,
              },
              errorCode: { type: 'string', nullable: true },
              stale: { type: 'boolean' },
              regulationTimeComplete: { type: 'boolean' },
            },
          },
        },
      },
    ],
    ['get', '/matches/{id}/score-odds', null, array('ScoreOddDTO')],
    [
      'post',
      '/matches/{matchId}/score-odds',
      'CreateScoreOddInput',
      ref('ScoreOddDTO'),
    ],
    [
      'post',
      '/matches/{matchId}/score-odds/template',
      'TemplateInput',
      { type: 'object', properties: { ok: { type: 'boolean' } } },
    ],
    [
      'patch',
      '/score-odds/{id}',
      'UpdateScoreOddInput',
      {
        type: 'object',
        properties: {
          odd: ref('ScoreOddDTO'),
          warning: {
            type: 'string',
            nullable: true,
            enum: ['EXISTING_BETS_UNCHANGED', null],
          },
        },
      },
    ],
    ['get', '/players', null, array('PlayerDTO')],
    ['post', '/players', 'CreatePlayerInput', ref('PlayerDTO')],
    ['patch', '/players/{id}', 'UpdatePlayerInput', ref('PlayerDTO')],
    [
      'post',
      '/matches/{matchId}/bets',
      'CreateBetEntryInput',
      ref('BetEntryDTO'),
    ],
    ['patch', '/bets/{id}', 'UpdateBetEntryInput', ref('BetEntryDTO')],
    ['delete', '/bets/{id}', 'VersionInput', ref('BetEntryDTO')],
    ['post', '/sync', 'SyncRequestInput', ref('SyncJobDTO')],
    [
      'get',
      '/sync/status',
      null,
      {
        type: 'object',
        properties: {
          jobs: array('SyncJobDTO'),
          provider: {
            type: 'object',
            required: ['id', 'keyConfigured', 'delayed'],
            properties: {
              id: { type: 'string' },
              keyConfigured: { type: 'boolean' },
              delayed: { type: 'boolean' },
            },
          },
        },
      },
    ],
  ];
  for (const [method, suffix, input, output] of routes) {
    const path = '/v1/workspaces/{workspaceId}' + suffix;
    const parameters = [...path.matchAll(/\{(\w+)\}/g)].map(([, name]) =>
      parameter(name, 'path', { type: 'string', format: 'uuid' }),
    );
    if (input && !suffix.endsWith('/settlement-preview'))
      parameters.push(
        parameter('Idempotency-Key', 'header', {
          type: 'string',
          format: 'uuid',
        }),
      );
    if (method === 'get' && suffix === '/matches') {
      for (const [name, schema] of Object.entries(
        generated.FixtureQuery.properties,
      ))
        parameters.push(parameter(name, 'query', schema, false));
    }
    if (method === 'get' && ['/players', '/teams'].includes(suffix))
      parameters.push(
        parameter('q', 'query', { type: 'string', maxLength: 100 }, false),
      );
    if (method === 'get' && ['/dashboard', '/leaderboard'].includes(suffix)) {
      for (const [name, schema] of Object.entries(
        generated.StatisticsQuery.properties,
      ))
        parameters.push(parameter(name, 'query', schema, false));
    }
    if (suffix.endsWith('/download'))
      parameters.push(
        parameter('format', 'query', { type: 'string', enum: ['csv'] }, false),
      );
    const operation = {
      tags: ['Operations'],
      security: [{ bearerAuth: [] }],
      parameters,
      responses: {
        200: { description: 'Success', content: json(output) },
        400: { description: 'Invalid input or missing odds' },
        401: { description: 'Authentication required' },
        403: { description: 'Insufficient workspace role' },
        404: { description: 'Record not visible in workspace' },
        409: {
          description:
            'Version conflict (details.current / details.submitted), duplicate or betting closed',
        },
      },
      ...(input
        ? { requestBody: { required: true, content: json(ref(input)) } }
        : {}),
    };
    if (suffix.endsWith('/download'))
      operation.responses[200].content = {
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
          schema: { type: 'string', format: 'binary' },
        },
        'text/csv': { schema: { type: 'string', format: 'binary' } },
      };
    (result[path] ??= {})[method] = operation;
  }
  return result;
}
