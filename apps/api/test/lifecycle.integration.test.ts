import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import {
  PrismaClient,
  AuthRepository,
  OperationsRepository,
  LifecycleRepository,
  ReportRepository,
  BusinessJobRepository,
} from '@scoreprediction/db';
import { BusinessJobService } from '../../worker/src/business-jobs.js';
import { buildApp } from '../src/app.js';
const enabled = process.env.RUN_DB_TESTS === '1';
describe.skipIf(!enabled)('Steps 10–13 lifecycle API and worker', () => {
  const schema = 'lifecycle_test_' + randomUUID().replaceAll('-', '');
  const base =
    process.env.DATABASE_URL ??
    'postgresql://unused:unused@localhost:5432/test';
  const url = new URL(base);
  url.searchParams.set('schema', schema);
  const root = new PrismaClient({ datasourceUrl: base }),
    db = new PrismaClient({ datasourceUrl: url.toString() });
  const auth = new AuthRepository(db),
    ops = new OperationsRepository(db),
    lifecycle = new LifecycleRepository(db),
    reports = new ReportRepository(db);
  const app = buildApp({}, auth, ops, db),
    business = new BusinessJobService(
      new BusinessJobRepository(db),
      lifecycle,
      reports,
      () => {},
    );
  let actor: string,
    w: string,
    token: string,
    viewer: string,
    foreign: string,
    match: string,
    player: string,
    odd: string,
    bet: string;
  const req = (
    method: 'GET' | 'POST' | 'PATCH',
    suffix: string,
    payload?: unknown,
    key = randomUUID(),
    access = token,
  ) =>
    app.inject({
      method,
      url: `/v1/workspaces/${w}${suffix}`,
      headers: { authorization: `Bearer ${access}`, 'idempotency-key': key },
      ...(payload === undefined
        ? {}
        : { payload: payload as Record<string, unknown> }),
    });
  const detail = async () => (await req('GET', `/matches/${match}`)).json();
  const result = (version: number, extra: Record<string, unknown> = {}) => ({
    expectedVersion: version,
    mode: 'score',
    homeScore: 1,
    awayScore: 0,
    source: 'manualOverride',
    reason: 'Reviewed official regulation result',
    ...extra,
  });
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
    actor = (await auth.createAdmin('owner@lifecycle.test', 'Owner', password))
      .id;
    w = (await auth.createWorkspace(actor, 'Lifecycle', 'Asia/Ho_Chi_Minh')).id;
    token = (await auth.login('owner@lifecycle.test', password)).tokens
      .accessToken;
    const v = await auth.createAdmin(
      'viewer@lifecycle.test',
      'Viewer',
      password,
    );
    await db.membership.create({
      data: { workspaceId: w, adminId: v.id, role: 'viewer' },
    });
    viewer = (await auth.login(v.email, password)).tokens.accessToken;
    const f = await auth.createAdmin(
      'other@lifecycle.test',
      'Foreign',
      password,
    );
    foreign = (await auth.login(f.email, password)).tokens.accessToken;
    await app.ready();
    match = (
      await req('POST', '/matches', {
        leagueId: null,
        homeTeamId: null,
        awayTeamId: null,
        homeTeam: 'H',
        awayTeam: 'A',
        matchDate: '2026-12-07T12:00:00Z',
        provider: null,
        externalId: null,
      })
    ).json().id;
    player = (
      await req('POST', '/players', { name: 'Player A', note: null })
    ).json().id;
    odd = (
      await req('POST', `/matches/${match}/score-odds`, {
        homeScore: 1,
        awayScore: 0,
        isOtherScore: false,
        multiplier: '730',
        multiplierScale: 100,
        displayOrder: 0,
      })
    ).json().id;
    await req('PATCH', `/matches/${match}/betting-status`, {
      expectedVersion: (await detail()).match.version,
      bettingStatus: 'open',
    });
    bet = (
      await req('POST', `/matches/${match}/bets`, {
        playerId: player,
        scoreOddId: odd,
        coins: '100',
        note: null,
      })
    ).json().id;
  }, 60_000);
  afterAll(async () => {
    await app.close();
    await db.$disconnect();
    if (enabled)
      await root.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await root.$disconnect();
  });
  it('guards sensitive operations and requires a locked match', async () => {
    const body = result((await detail()).match.version);
    const p = await req('POST', `/matches/${match}/settlement-preview`, body);
    expect(p.statusCode).toBe(200);
    expect(p.json().totalPayout).toBe('730');
    expect(
      (
        await req('POST', `/matches/${match}/settle`, {
          ...body,
          previewToken: p.json().previewToken,
        })
      ).json().code,
    ).toBe('BETTING_MUST_BE_LOCKED');
    expect(
      (
        await req(
          'POST',
          `/matches/${match}/settle`,
          { ...body, previewToken: p.json().previewToken },
          randomUUID(),
          viewer,
        )
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await req(
          'GET',
          '/dashboard?period=all',
          undefined,
          randomUUID(),
          foreign,
        )
      ).statusCode,
    ).toBe(404);
    await req('PATCH', `/matches/${match}/betting-status`, {
      expectedVersion: body.expectedVersion,
      bettingStatus: 'locked',
    });
  });
  it('rejects a stale preview after an admin edits a locked bet, then settles exactly once', async () => {
    const body = result((await detail()).match.version),
      preview = (
        await req('POST', `/matches/${match}/settlement-preview`, body)
      ).json();
    await req('PATCH', `/bets/${bet}`, {
      coins: '99',
      note: 'Correction',
      expectedVersion: 1,
    });
    expect(
      (
        await req('POST', `/matches/${match}/settle`, {
          ...body,
          previewToken: preview.previewToken,
        })
      ).json().code,
    ).toBe('PREVIEW_CHANGED');
    const fresh = (
      await req('POST', `/matches/${match}/settlement-preview`, body)
    ).json();
    expect(fresh.totalPayout).toBe('723');
    const key = randomUUID(),
      payload = { ...body, previewToken: fresh.previewToken };
    const replies = await Promise.all([
      req('POST', `/matches/${match}/settle`, payload, key),
      req('POST', `/matches/${match}/settle`, payload, key),
    ]);
    expect(replies.map((r) => r.statusCode)).toEqual([200, 200]);
    const current = await detail();
    expect(current.match.bettingStatus).toBe('settled');
    expect(current.bets[0].settledPayout).toBe('723');
    expect(
      await db.auditEvent.count({
        where: { workspaceId: w, action: 'settle' },
      }),
    ).toBe(1);
    expect(
      (
        await req('POST', `/matches/${match}/settle`, {
          ...result(current.match.version),
          previewToken: '0'.repeat(64),
        })
      ).statusCode,
    ).toBe(409);
  });
  it('reopens safely, retains previous payout, previews a correction delta and refunds voided bets', async () => {
    let current = await detail();
    expect(
      (
        await req('POST', `/matches/${match}/reopen`, {
          expectedVersion: current.match.version,
          reason: 'Correct regulation score',
        })
      ).statusCode,
    ).toBe(200);
    current = await detail();
    expect(current.match.bettingStatus).toBe('locked');
    expect(current.match.resultSource).toBe('manualOverride');
    expect(current.bets[0].status).toBe('pending');
    expect(current.bets[0].settledPayout).toBeNull();
    const body = result(current.match.version, {
        mode: 'void',
        homeScore: null,
        awayScore: null,
        reason: 'Cancelled indefinitely',
      }),
      preview = (
        await req('POST', `/matches/${match}/settlement-preview`, body)
      ).json();
    expect(preview.previousPayout).toBe('723');
    expect(preview.totalPayout).toBe('99');
    expect(preview.delta).toBe('-624');
    expect(
      (
        await req('POST', `/matches/${match}/settle`, {
          ...body,
          previewToken: preview.previewToken,
        })
      ).statusCode,
    ).toBe(200);
    expect((await detail()).bets[0].status).toBe('voided');
    const stats = (
      await req('GET', '/dashboard?period=day&date=2026-12-07')
    ).json();
    expect(stats).toMatchObject({
      totalCoins: '99',
      totalPayout: '99',
      profit: '0',
      voided: 1,
      decidedEntries: 0,
      timezone: 'Asia/Ho_Chi_Minh',
      winRate: 0,
    });
    expect(stats.leaderboard).toHaveLength(0);
  });
  it('imports a reviewed OCR draft without losing bets/snapshots and detects concurrent grid edits', async () => {
    let current = await detail();
    await req('POST', `/matches/${match}/reopen`, {
      expectedVersion: current.match.version,
      reason: 'Test reviewed odds import',
    });
    current = await detail();
    const payload = {
      expectedVersion: current.match.version,
      expectedGridRevision: current.oddsRevision,
      mode: 'replace',
      acknowledged: true,
      rows: [
        {
          homeScore: 1,
          awayScore: 0,
          isOtherScore: false,
          multiplier: '1200',
          sourceConfidence: 0.55,
        },
      ],
    };
    expect(
      (
        await req('POST', `/matches/${match}/score-odds/import`, {
          ...payload,
          acknowledged: false,
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await req('POST', `/matches/${match}/score-odds/import`, {
          ...payload,
          rows: [...payload.rows, ...payload.rows],
        })
      ).json().code,
    ).toBe('IMPORT_INVALID');
    await req('PATCH', `/score-odds/${odd}`, {
      multiplier: '800',
      multiplierScale: 100,
      isActive: true,
      expectedVersion: current.odds[0].version,
    });
    expect(
      (await req('POST', `/matches/${match}/score-odds/import`, payload)).json()
        .code,
    ).toBe('VERSION_CONFLICT');
    current = await detail();
    const imported = await req('POST', `/matches/${match}/score-odds/import`, {
      ...payload,
      expectedVersion: current.match.version,
      expectedGridRevision: current.oddsRevision,
    });
    expect(imported.statusCode).toBe(200);
    current = await detail();
    expect(current.odds[0]).toMatchObject({
      source: 'ocr',
      multiplier: '1200',
      sourceConfidence: 0.55,
    });
    expect(current.bets[0].multiplierSnapshot).toBe('730');
    expect(current.bets).toHaveLength(1);
  });
  it('settles eligible provider jobs idempotently but skips stale/manual/already-settled results', async () => {
    const auto = await db.match.create({
      data: {
        workspaceId: w,
        homeTeam: 'Provider H',
        awayTeam: 'Provider A',
        matchDate: new Date(),
        provider: 'mock',
        externalId: 'auto-finished',
        matchStatus: 'finished',
        bettingStatus: 'locked',
        actualHomeScore: 1,
        actualAwayScore: 0,
        regulationTimeComplete: true,
        providerResultConfidence: 1,
        providerLastUpdatedAt: new Date(),
      },
    });
    const o = await db.scoreOdd.create({
      data: {
        workspaceId: w,
        matchId: auto.id,
        homeScore: 1,
        awayScore: 0,
        multiplier: 730n,
      },
    });
    await db.betEntry.create({
      data: {
        workspaceId: w,
        matchId: auto.id,
        scoreOddId: o.id,
        playerId: player,
        coins: 100n,
        multiplierSnapshot: 730n,
        scoreLabelSnapshot: '1-0',
      },
    });
    for (let i = 0; i < 2; i++)
      await db.syncJob.create({
        data: {
          workspaceId: w,
          type: 'settlement',
          provider: 'mock',
          idempotencyKey: randomUUID(),
          payload: { matchId: auto.id, matchVersion: auto.version },
        },
      });
    await business.runOne();
    await business.runOne();
    expect(
      (await db.match.findUniqueOrThrow({ where: { id: auto.id } }))
        .bettingStatus,
    ).toBe('settled');
    expect(
      await db.auditEvent.count({
        where: { entityId: auto.id, action: 'settle' },
      }),
    ).toBe(1);
    const row = await db.match.update({
      where: { id: auto.id },
      data: {
        bettingStatus: 'locked',
        resultSource: 'manualOverride',
        version: { increment: 1 },
      },
    });
    expect(
      await lifecycle.automatic({
        id: randomUUID(),
        workspaceId: w,
        provider: 'mock',
        payload: { matchId: row.id, matchVersion: row.version },
      }),
    ).toEqual({ skipped: true });
    for (const timestamp of [
      new Date('2000-01-01T00:00:00Z'),
      new Date(Date.now() + 86_400_000),
    ]) {
      const blocked = await db.match.update({
        where: { id: auto.id },
        data: {
          resultSource: 'api',
          providerLastUpdatedAt: timestamp,
          version: { increment: 1 },
        },
      });
      expect(
        await lifecycle.automatic({
          id: randomUUID(),
          workspaceId: w,
          provider: 'mock',
          payload: { matchId: blocked.id, matchVersion: blocked.version },
        }),
      ).toEqual({ skipped: true });
    }
  });
  it('captures immutable daily snapshots, generates six-sheet reports through worker, downloads XLSX/CSV and guards viewers', async () => {
    const payload = { reportDate: '2026-12-07', fileFormat: 'xlsx' },
      a = await req('POST', '/reports/daily', payload),
      b = await req('POST', '/reports/daily', payload);
    expect(a.statusCode).toBe(200);
    expect(b.json().id).toBe(a.json().id);
    expect(
      (await req('POST', '/reports/daily', payload, randomUUID(), viewer))
        .statusCode,
    ).toBe(403);
    expect(
      (await req('GET', `/reports/${a.json().id}/download`)).statusCode,
    ).toBe(409);
    for (let i = 0; i < 10; i++) {
      if (!(await business.runOne())) break;
    }
    const list = (await req('GET', '/reports')).json();
    expect(
      list.find((r: { id: string }) => r.id === a.json().id),
    ).toMatchObject({ status: 'completed' });
    const xlsx = await req(
      'GET',
      `/reports/${a.json().id}/download`,
      undefined,
      randomUUID(),
      viewer,
    );
    expect(xlsx.statusCode).toBe(200);
    expect(xlsx.rawPayload.subarray(0, 2).toString()).toBe('PK');
    const csv = await req('GET', `/reports/${a.json().id}/download?format=csv`);
    expect(csv.body).toContain('Player Settlement');
    expect(csv.body).toContain('Player A');
    expect(
      (
        await req(
          'GET',
          `/reports/${a.json().id}/download`,
          undefined,
          randomUUID(),
          foreign,
        )
      ).statusCode,
    ).toBe(404);
    const report = await db.dailyReportExport.findUniqueOrThrow({
      where: { id: a.json().id },
    });
    expect(report.fileChecksum).toMatch(/^[a-f0-9]{64}$/);
    expect(report.snapshot).not.toBeNull();
  });
});
