import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { PrismaClient, FixtureSyncRepository } from '@scoreprediction/db';
import {
  MockFootballDataProvider,
  mockFootballDataset,
} from '@scoreprediction/football-provider';
import { FixtureSyncService } from '../src/fixture-sync-service.js';

const enabled = process.env.RUN_DB_TESTS === '1';
describe.skipIf(!enabled)('Worker provider → durable queue → database', () => {
  const schema = 'worker_test_' + randomUUID().replaceAll('-', '');
  const baseUrl =
    process.env.DATABASE_URL ??
    'postgresql://unused:unused@localhost:5432/test';
  const url = new URL(baseUrl);
  url.searchParams.set('schema', schema);
  const root = new PrismaClient({ datasourceUrl: baseUrl });
  const db = new PrismaClient({ datasourceUrl: url.toString() });
  const repository = new FixtureSyncRepository(db);
  const timestamp = new Date().toISOString();
  const dataset = {
    ...mockFootballDataset,
    lastUpdatedAt: timestamp,
    competitions: mockFootballDataset.competitions.map((x) => ({
      ...x,
      providerLastUpdatedAt: timestamp,
    })),
    seasons: mockFootballDataset.seasons.map((x) => ({
      ...x,
      providerLastUpdatedAt: timestamp,
    })),
    teams: mockFootballDataset.teams.map((x) => ({
      ...x,
      providerLastUpdatedAt: timestamp,
    })),
    fixtures: mockFootballDataset.fixtures.map((x) => ({
      ...x,
      providerLastUpdatedAt: timestamp,
    })),
  };
  const service = new FixtureSyncService(
    repository,
    new MockFootballDataProvider({ dataset }),
    vi.fn(),
  );
  let workspace: string;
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
    workspace = (await db.workspace.create({ data: { name: 'Worker test' } }))
      .id;
  }, 60_000);
  afterAll(async () => {
    await db.$disconnect();
    if (enabled)
      await root.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await root.$disconnect();
  });
  it('discovers competitions, follows a league, imports fixtures/logos/scores and repeats without duplicates', async () => {
    await repository.schedule('mock', 'first');
    expect(await service.runOne()).toBe(true);
    const league = await db.league.findFirstOrThrow({
      where: { workspaceId: workspace },
    });
    await db.league.update({
      where: { id: league.id },
      data: { isFollowed: true },
    });
    for (let i = 0; i < 3; i++) expect(await service.runOne()).toBe(true);
    expect(await db.team.count()).toBe(2);
    expect(await db.match.count()).toBe(3);
    const finished = await db.match.findFirstOrThrow({
      where: { externalId: 'mock-finished' },
    });
    expect(finished.actualHomeScore).toBe(1);
    expect(finished.providerHomeScoreRaw).toBe(3);
    expect(finished.syncStatus).toBe('ok');
    expect(finished.regulationTimeComplete).toBe(true);
    expect(await db.syncJob.count({ where: { type: 'settlement' } })).toBe(1);
    await repository.schedule('mock', 'second');
    for (let i = 0; i < 4; i++) await service.runOne();
    expect(await db.match.count()).toBe(3);
    expect(await db.team.count()).toBe(2);
    expect(await db.syncJob.count({ where: { type: 'settlement' } })).toBe(1);
    expect(
      (await db.match.findUniqueOrThrow({ where: { id: finished.id } }))
        .version,
    ).toBe(finished.version);
    expect(
      (await db.match.findUniqueOrThrow({ where: { id: finished.id } }))
        .updatedAt,
    ).toEqual(finished.updatedAt);
    expect(await service.runOne()).toBe(false); // settlement is not executed before step 10
  });
  it('honors provider-wide cooldown, including manually queued jobs', async () => {
    await repository.schedule('mock', 'cooldown');
    const job = await db.syncJob.findFirstOrThrow({
      where: { status: 'queued', type: 'competitions' },
    });
    await repository.fail(job, 'RATE_LIMITED', new Date(Date.now() + 60_000));
    expect(await repository.claim('mock')).toBeNull();
  });
});
