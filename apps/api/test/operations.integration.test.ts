import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AuthRepository,
  OperationsRepository,
  FixtureSyncRepository,
  PrismaClient,
} from '@scoreprediction/db';
import type { FootballFixture } from '@scoreprediction/domain';
import { buildApp } from '../src/app.js';

const enabled = process.env.RUN_DB_TESTS === '1';
describe.skipIf(!enabled)('Steps 6–9: isolated workspace operations', () => {
  const schema = 'operations_test_' + randomUUID().replaceAll('-', '');
  const baseUrl =
    process.env.DATABASE_URL ??
    'postgresql://unused:unused@localhost:5432/test';
  const url = new URL(baseUrl);
  url.searchParams.set('schema', schema);
  const db = new PrismaClient({ datasourceUrl: url.toString() });
  const root = new PrismaClient({ datasourceUrl: baseUrl });
  const auth = new AuthRepository(db);
  const operations = new OperationsRepository(db);
  const sync = new FixtureSyncRepository(db);
  const app = buildApp({}, auth, operations);
  let actor: string,
    workspace: string,
    token: string,
    viewerToken: string,
    foreignToken: string;
  let matchId: string, oddId: string, playerId: string, betId: string;
  const request = (
    method: 'POST' | 'PATCH' | 'DELETE' | 'GET',
    suffix: string,
    body?: unknown,
    key = randomUUID(),
    access = token,
  ) =>
    app.inject({
      method,
      url: `/v1/workspaces/${workspace}${suffix}`,
      headers: { authorization: `Bearer ${access}`, 'idempotency-key': key },
      ...(body === undefined
        ? {}
        : { payload: body as Record<string, unknown> }),
    });
  const matchInput = {
    leagueId: null,
    homeTeamId: null,
    awayTeamId: null,
    homeTeam: 'Home',
    awayTeam: 'Away',
    matchDate: '2026-12-07T12:00:00Z',
    provider: null,
    externalId: null,
  };
  const oddInput = {
    homeScore: 1,
    awayScore: 0,
    isOtherScore: false,
    multiplier: '730',
    multiplierScale: 100,
    displayOrder: 0,
  };
  beforeAll(async () => {
    await root.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    execFileSync(
      process.execPath,
      [
        resolve('../../packages/db/node_modules/prisma/build/index.js'),
        'migrate',
        'deploy',
        '--schema',
        resolve('../../packages/db/prisma/schema.prisma'),
      ],
      { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: 'pipe' },
    );
    const password = randomUUID();
    const admin = await auth.createAdmin(
      'ops@example.com',
      'Operator',
      password,
    );
    actor = admin.id;
    workspace = (await auth.createWorkspace(actor, 'Operations')).id;
    token = (await auth.login(admin.email, password)).tokens.accessToken;
    const viewer = await auth.createAdmin(
      'viewer@example.com',
      'Viewer',
      password,
    );
    await db.membership.create({
      data: { workspaceId: workspace, adminId: viewer.id, role: 'viewer' },
    });
    viewerToken = (await auth.login(viewer.email, password)).tokens.accessToken;
    const stranger = await auth.createAdmin(
      'foreign@example.com',
      'Foreign',
      password,
    );
    foreignToken = (await auth.login(stranger.email, password)).tokens
      .accessToken;
    await app.ready();
  }, 60_000);
  afterAll(async () => {
    await app.close();
    await db.$disconnect();
    if (enabled)
      await root.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await root.$disconnect();
  });
  it('guards every operation and enforces idempotency and payload identity', async () => {
    expect(
      (await request('GET', '/leagues', undefined, randomUUID(), foreignToken))
        .statusCode,
    ).toBe(404);
    expect(
      (await request('POST', '/matches', matchInput, randomUUID(), viewerToken))
        .statusCode,
    ).toBe(403);
    const source = (await request('GET', '/sync/status')).json().provider;
    expect(Object.keys(source).sort()).toEqual([
      'delayed',
      'id',
      'keyConfigured',
    ]);
    const key = randomUUID();
    const replies = await Promise.all([
      request('POST', '/matches', matchInput, key),
      request('POST', '/matches', matchInput, key),
    ]);
    expect(replies.map((r) => r.statusCode)).toEqual([200, 200]);
    matchId = replies[0]!.json().id;
    expect(replies[1]!.json().id).toBe(matchId);
    expect(await db.match.count({ where: { workspaceId: workspace } })).toBe(1);
    expect(
      (
        await request(
          'POST',
          '/matches',
          { ...matchInput, homeTeam: 'Changed' },
          key,
        )
      ).statusCode,
    ).toBe(409);
    expect(
      (
        await request('PATCH', `/matches/${matchId}/betting-status`, {
          expectedVersion: 1,
          bettingStatus: 'open',
        })
      ).json().code,
    ).toBe('ODDS_REQUIRED');
  });
  it('creates odds, rejects duplicates and returns current/submitted versions on conflict', async () => {
    const odd = await request(
      'POST',
      `/matches/${matchId}/score-odds`,
      oddInput,
    );
    expect(odd.statusCode).toBe(200);
    oddId = odd.json().id;
    expect(
      (await request('POST', `/matches/${matchId}/score-odds`, oddInput)).json()
        .code,
    ).toBe('DUPLICATE_SCORE');
    expect(
      (
        await request('POST', `/matches/${matchId}/score-odds`, {
          ...oddInput,
          multiplier: '0',
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await request('POST', `/matches/${matchId}/score-odds`, {
          ...oddInput,
          multiplier: '100000001',
        })
      ).statusCode,
    ).toBe(400);
    const body = {
      multiplier: '800',
      multiplierScale: 100,
      isActive: true,
      expectedVersion: 1,
    };
    const edits = await Promise.all([
      request('PATCH', `/score-odds/${oddId}`, body),
      request('PATCH', `/score-odds/${oddId}`, { ...body, multiplier: '900' }),
    ]);
    expect(edits.map((x) => x.statusCode).sort()).toEqual([200, 409]);
    const conflict = edits.find((x) => x.statusCode === 409)!.json();
    expect(conflict.code).toBe('VERSION_CONFLICT');
    expect(conflict.details.current.version).toBe(2);
    expect(conflict.details.submitted.expectedVersion).toBe(1);
  });
  it('keeps independent bets, immutable snapshots and prevents retry duplication', async () => {
    const player = await request('POST', '/players', {
      name: 'Nguyễn A',
      note: null,
    });
    playerId = player.json().id;
    expect((await request('GET', '/players?q=nguyen')).json()[0].id).toBe(
      playerId,
    );
    const vietnamese = await request('POST', '/players', {
      name: 'Đặng Văn B',
      note: null,
    });
    expect((await request('GET', '/players?q=dang')).json()[0].id).toBe(
      vietnamese.json().id,
    );
    expect(
      (
        await request('POST', `/matches/${matchId}/bets`, {
          playerId,
          scoreOddId: oddId,
          coins: '100',
          note: null,
        })
      ).json().code,
    ).toBe('BETTING_CLOSED');
    expect(
      (
        await request('PATCH', `/matches/${matchId}/betting-status`, {
          expectedVersion: 1,
          bettingStatus: 'open',
        })
      ).statusCode,
    ).toBe(200);
    const key = randomUUID();
    const body = { playerId, scoreOddId: oddId, coins: '100', note: null };
    const bets = await Promise.all([
      request('POST', `/matches/${matchId}/bets`, body, key),
      request('POST', `/matches/${matchId}/bets`, body, key),
    ]);
    betId = bets[0]!.json().id;
    expect(bets[1]!.json().id).toBe(betId);
    const snapshot = bets[0]!.json().multiplierSnapshot;
    expect(
      (
        await request('POST', `/matches/${matchId}/bets`, {
          ...body,
          expectedOddVersion: 1,
        })
      ).json().code,
    ).toBe('VERSION_CONFLICT');
    const changed = await request('PATCH', `/score-odds/${oddId}`, {
      multiplier: '1200',
      multiplierScale: 100,
      isActive: true,
      expectedVersion: 2,
    });
    expect(changed.json().warning).toBe('EXISTING_BETS_UNCHANGED');
    expect(
      (await request('GET', `/matches/${matchId}`)).json().bets[0]
        .multiplierSnapshot,
    ).toBe(snapshot);
    const other = await request('POST', `/matches/${matchId}/score-odds`, {
      ...oddInput,
      homeScore: null,
      awayScore: null,
      isOtherScore: true,
    });
    const second = await request('POST', `/matches/${matchId}/bets`, {
      ...body,
      scoreOddId: other.json().id,
      coins: '50',
    });
    expect(second.statusCode).toBe(200);
    expect(
      (await request('GET', `/matches/${matchId}`)).json().bets,
    ).toHaveLength(2);
    for (const coins of ['0', '-1', '1.5', '9223372036854775808'])
      expect(
        (await request('POST', `/matches/${matchId}/bets`, { ...body, coins }))
          .statusCode,
      ).toBe(400);
    await request('PATCH', `/matches/${matchId}/betting-status`, {
      expectedVersion: 2,
      bettingStatus: 'locked',
    });
    expect(
      (await request('POST', `/matches/${matchId}/bets`, body)).statusCode,
    ).toBe(409);
    expect(
      (
        await request('PATCH', `/bets/${betId}`, {
          expectedVersion: 1,
          coins: '120',
          note: 'Reviewed after lock',
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (await request('DELETE', `/bets/${betId}`, { expectedVersion: 2 }))
        .statusCode,
    ).toBe(200);
    expect(
      (await db.betEntry.findUniqueOrThrow({ where: { id: betId } })).deletedAt,
    ).not.toBeNull();
    expect(
      await db.auditEvent.count({
        where: { workspaceId: workspace, action: 'bet.delete' },
      }),
    ).toBe(1);
  });
  it('rejects cross-workspace player/odd references, viewer writes and idempotency-key reuse across targets', async () => {
    const stranger = await db.adminAccount.findUniqueOrThrow({
      where: { email: 'foreign@example.com' },
    });
    const other = await auth.createWorkspace(stranger.id, 'Foreign workspace');
    const foreignMatch = await db.match.create({
      data: {
        workspaceId: other.id,
        homeTeam: 'Foreign Home',
        awayTeam: 'Foreign Away',
        matchDate: new Date(),
      },
    });
    const foreignOdd = await db.scoreOdd.create({
      data: {
        workspaceId: other.id,
        matchId: foreignMatch.id,
        homeScore: 0,
        awayScore: 0,
        multiplier: 100n,
      },
    });
    const foreignPlayer = await db.player.create({
      data: {
        workspaceId: other.id,
        name: 'Foreign',
        normalizedName: 'foreign',
      },
    });
    const current = (await request('GET', `/matches/${matchId}`)).json().match;
    await request('PATCH', `/matches/${matchId}/betting-status`, {
      expectedVersion: current.version,
      bettingStatus: 'open',
    });
    expect(
      (
        await request('POST', `/matches/${matchId}/bets`, {
          playerId: foreignPlayer.id,
          scoreOddId: oddId,
          coins: '50',
          note: null,
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await request('POST', `/matches/${matchId}/bets`, {
          playerId,
          scoreOddId: foreignOdd.id,
          coins: '50',
          note: null,
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await request(
          'PATCH',
          `/score-odds/${oddId}`,
          {
            multiplier: '100',
            multiplierScale: 100,
            isActive: false,
            expectedVersion: 3,
          },
          randomUUID(),
          viewerToken,
        )
      ).statusCode,
    ).toBe(403);
    const second = (
      await request('POST', '/matches', { ...matchInput, homeTeam: 'Second' })
    ).json();
    const key = randomUUID();
    const body = { expectedVersion: 1, isFollowed: true };
    expect(
      (await request('POST', `/matches/${second.id}/follow`, body, key))
        .statusCode,
    ).toBe(200);
    expect(
      (await request('POST', `/matches/${matchId}/follow`, body, key))
        .statusCode,
    ).toBe(409);
  });
  it('merges template without replacing existing multipliers or duplicating Other', async () => {
    const current = (await request('GET', `/matches/${matchId}`)).json();
    const body = { multiplier: '730', expectedVersion: current.match.version };
    expect(
      (await request('POST', `/matches/${matchId}/score-odds/template`, body))
        .statusCode,
    ).toBe(200);
    const detail = (await request('GET', `/matches/${matchId}`)).json();
    expect(detail.odds).toHaveLength(26);
    expect(
      detail.odds.find((x: { id: string }) => x.id === oddId).multiplier,
    ).toBe('1200');
    await request('POST', `/matches/${matchId}/score-odds/template`, {
      ...body,
      expectedVersion: detail.match.version,
    });
    expect(
      (await request('GET', `/matches/${matchId}`)).json().odds,
    ).toHaveLength(26);
    expect(
      (
        await request(
          'GET',
          '/matches?from=2026-12-07T00%3A00%3A00Z&to=2026-12-08T00%3A00%3A00Z&q=Home',
        )
      ).json().items,
    ).toHaveLength(1);
  });
  it('upserts fixtures idempotently, preserves regulation 1–1 vs raw 3–2 and queues settlement exactly once', async () => {
    await sync.competitions(workspace, [
      {
        provider: 'mock',
        externalId: 'cup',
        name: 'Mock Cup',
        countryCode: null,
        providerLastUpdatedAt: null,
      },
    ]);
    const league = await db.league.findFirstOrThrow({
      where: { workspaceId: workspace, externalId: 'cup' },
    });
    const fixture: FootballFixture = {
      provider: 'mock',
      externalId: 'finished',
      competitionExternalId: 'cup',
      seasonExternalId: null,
      homeTeamExternalId: 'h',
      awayTeamExternalId: 'a',
      homeTeam: 'H',
      awayTeam: 'A',
      matchDate: '2026-12-07T12:00:00Z',
      matchStatus: 'finished',
      providerPeriod: 'finished',
      minute: null,
      providerLastUpdatedAt: new Date().toISOString(),
      rawScore: { home: 3, away: 2 },
      regulationScore: { home: 1, away: 1 },
      regulationTimeComplete: true,
      isExtraTime: true,
      isPenaltyShootout: false,
      resultConfidence: 1,
    };
    await Promise.all([
      sync.fixture(workspace, league.id, fixture, false),
      sync.fixture(workspace, league.id, fixture, false),
    ]);
    await sync.fixture(workspace, league.id, fixture, false);
    expect(
      await db.match.count({
        where: { workspaceId: workspace, externalId: 'finished' },
      }),
    ).toBe(1);
    const row = await db.match.findFirstOrThrow({
      where: { workspaceId: workspace, externalId: 'finished' },
    });
    expect([
      row.actualHomeScore,
      row.actualAwayScore,
      row.providerHomeScoreRaw,
      row.providerAwayScoreRaw,
    ]).toEqual([1, 1, 3, 2]);
    expect(
      await db.syncJob.count({
        where: { workspaceId: workspace, type: 'settlement' },
      }),
    ).toBe(1);
    await sync.fixture(
      workspace,
      league.id,
      {
        ...fixture,
        rawScore: { home: 9, away: 9 },
        providerLastUpdatedAt: '2020-01-01T00:00:00Z',
      },
      true,
    );
    expect(
      (await db.match.findUniqueOrThrow({ where: { id: row.id } }))
        .providerHomeScoreRaw,
    ).toBe(3);
    const job = await db.syncJob.create({
      data: {
        workspaceId: workspace,
        provider: 'mock',
        type: 'fixtures',
        idempotencyKey: randomUUID(),
      },
    });
    await sync.fail(job, 'UNAVAILABLE', null);
    const retained = await db.match.findUniqueOrThrow({
      where: { id: row.id },
    });
    expect(retained.actualHomeScore).toBe(1);
    expect(retained.syncStatus).toBe('error');
  });
});
