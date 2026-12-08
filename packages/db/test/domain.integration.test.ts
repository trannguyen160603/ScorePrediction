import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  cpSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  PrismaClient,
  WorkspaceRepository,
  betEntryToDTO,
  sessionInfoToDTO,
  adminProfileToDTO,
  matchToDTO,
} from '../src/index.js';
import { betEntryDTOSchema, matchDTOSchema } from '@scoreprediction/contracts';

const run = process.env.RUN_DB_TESTS === '1';
describe.skipIf(!run)(
  'Domain schema, migration and workspace isolation',
  () => {
    const baseUrl = process.env.DATABASE_URL!;
    const schema = 'domain_test_' + randomUUID().replaceAll('-', '');
    const upgradeSchema = 'upgrade_test_' + randomUUID().replaceAll('-', '');
    const scoped = (name: string) => {
      const url = new URL(baseUrl);
      url.searchParams.set('schema', name);
      return url.toString();
    };
    const root = new PrismaClient({ datasourceUrl: baseUrl });
    const db = new PrismaClient({
      datasourceUrl: baseUrl
        ? scoped(schema)
        : 'postgresql://unused:unused@localhost:5432/test',
    });
    const repository = new WorkspaceRepository(db);
    let actor: string,
      stranger: string,
      viewer: string,
      workspace: string,
      other: string;
    let league: string,
      foreignLeague: string,
      player: string,
      match: string,
      odd: string;
    const actorData = () => ({
      workspaceId: workspace,
      createdByAdminId: actor,
      updatedByAdminId: actor,
    });
    const matchInput = (externalId: string | null = null) => ({
      leagueId: league,
      homeTeamId: null,
      awayTeamId: null,
      homeTeam: 'Home',
      awayTeam: 'Away',
      matchDate: '2026-12-07T12:00:00.000Z',
      provider: externalId ? 'test-provider' : null,
      externalId,
    });
    const migrate = (url: string, schemaPath = 'prisma/schema.prisma') =>
      execFileSync(
        process.execPath,
        [
          'node_modules/prisma/build/index.js',
          'migrate',
          'deploy',
          '--schema',
          schemaPath,
        ],
        {
          cwd: resolve('..', 'db'),
          env: { ...process.env, DATABASE_URL: url },
          stdio: 'pipe',
        },
      );
    beforeAll(async () => {
      await root.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
      migrate(scoped(schema));
      actor = (
        await db.adminAccount.create({
          data: {
            email: 'domain@example.test',
            displayName: 'Actor',
            passwordHash: 'private-test-hash',
          },
        })
      ).id;
      stranger = (
        await db.adminAccount.create({
          data: {
            email: 'stranger@example.test',
            displayName: 'Stranger',
            passwordHash: 'private-test-hash',
          },
        })
      ).id;
      viewer = (
        await db.adminAccount.create({
          data: {
            email: 'viewer@example.test',
            displayName: 'Viewer',
            passwordHash: 'private-test-hash',
          },
        })
      ).id;
      workspace = (
        await db.workspace.create({
          data: {
            name: 'Workspace A',
            memberships: {
              create: [
                { adminId: actor, role: 'owner' },
                { adminId: viewer, role: 'viewer' },
              ],
            },
          },
        })
      ).id;
      other = (
        await db.workspace.create({
          data: {
            name: 'Workspace B',
            memberships: { create: { adminId: stranger, role: 'owner' } },
          },
        })
      ).id;
      league = (
        await db.league.create({ data: { ...actorData(), name: 'League A' } })
      ).id;
      foreignLeague = (
        await db.league.create({
          data: { workspaceId: other, name: 'League B' },
        })
      ).id;
      player = (
        await db.player.create({
          data: {
            ...actorData(),
            name: 'Player A',
            normalizedName: 'player a',
          },
        })
      ).id;
      match = (
        await repository.createMatch(actor, workspace, matchInput('initial'))
      ).id;
      odd = (
        await db.scoreOdd.create({
          data: {
            ...actorData(),
            matchId: match,
            homeScore: 1,
            awayScore: 0,
            multiplier: 730n,
          },
        })
      ).id;
    }, 60000);
    afterAll(async () => {
      await db.$disconnect();
      for (const name of [schema, upgradeSchema])
        if (/^(domain|upgrade)_test_[a-f0-9]{32}$/.test(name))
          await root.$executeRawUnsafe(
            `DROP SCHEMA IF EXISTS "${name}" CASCADE`,
          );
      await root.$disconnect();
    });
    it('migrates from empty and exposes all requested tables and indexes', async () => {
      const tables = await db.$queryRaw<
        Array<{ tablename: string }>
      >`SELECT tablename FROM pg_tables WHERE schemaname = ${schema}`;
      expect(tables.map((row) => row.tablename)).toEqual(
        expect.arrayContaining([
          'Workspace',
          'AdminAccount',
          'Membership',
          'League',
          'Team',
          'Match',
          'ScoreOdd',
          'Player',
          'BetEntry',
          'AuditEvent',
          'DailyReportExport',
          'SyncJob',
          'Session',
        ]),
      );
      const indexes = await db.$queryRaw<
        Array<{ indexdef: string }>
      >`SELECT indexdef FROM pg_indexes WHERE schemaname = ${schema} AND tablename = 'Match'`;
      const definitions = indexes.map((row) => row.indexdef).join('\n');
      for (const field of [
        'matchDate',
        'matchStatus',
        'leagueId',
        'externalId',
      ])
        expect(definitions).toContain(field);
    });
    it('preserves existing auth credentials, sessions and membership during upgrade', async () => {
      await root.$executeRawUnsafe(`CREATE SCHEMA "${upgradeSchema}"`);
      const temporary = mkdtempSync(join(tmpdir(), 'scoreprediction-upgrade-'));
      const upgrade = new PrismaClient({
        datasourceUrl: scoped(upgradeSchema),
      });
      const id = randomUUID(),
        workspaceId = randomUUID(),
        sessionId = randomUUID();
      try {
        writeFileSync(
          join(temporary, 'schema.prisma'),
          readFileSync('prisma/schema.prisma'),
        );
        mkdirSync(join(temporary, 'migrations'));
        for (const migration of [
          '20261207000000_bootstrap',
          '20261207010000_auth',
        ])
          cpSync(
            join('prisma/migrations', migration),
            join(temporary, 'migrations', migration),
            { recursive: true },
          );
        cpSync(
          'prisma/migrations/migration_lock.toml',
          join(temporary, 'migrations/migration_lock.toml'),
        );
        migrate(scoped(upgradeSchema), join(temporary, 'schema.prisma'));
        await upgrade.$executeRawUnsafe(
          `INSERT INTO "${upgradeSchema}"."AdminAccount" (id, email, "displayName", "passwordHash", "updatedAt") VALUES ($1::uuid, 'upgrade@example.test', 'Existing', 'preserved-password-hash', NOW())`,
          id,
        );
        await upgrade.$executeRawUnsafe(
          `INSERT INTO "${upgradeSchema}"."Workspace" (id, name) VALUES ($1::uuid, 'Existing workspace')`,
          workspaceId,
        );
        await upgrade.$executeRawUnsafe(
          `INSERT INTO "${upgradeSchema}"."Membership" ("workspaceId", "adminId", role) VALUES ($1::uuid, $2::uuid, 'owner')`,
          workspaceId,
          id,
        );
        await upgrade.$executeRawUnsafe(
          `INSERT INTO "${upgradeSchema}"."Session" (id, "adminId", "accessTokenHash", "accessExpiresAt", "expiresAt") VALUES ($1::uuid, $2::uuid, 'preserved-access-digest', NOW() + interval '1 day', NOW() + interval '30 days')`,
          sessionId,
          id,
        );
        migrate(scoped(upgradeSchema));
        expect(
          (await upgrade.adminAccount.findUniqueOrThrow({ where: { id } }))
            .passwordHash,
        ).toBe('preserved-password-hash');
        expect(
          (
            await upgrade.session.findUniqueOrThrow({
              where: { id: sessionId },
            })
          ).accessTokenHash,
        ).toBe('preserved-access-digest');
        const member = await upgrade.membership.findUniqueOrThrow({
          where: { workspaceId_adminId: { workspaceId, adminId: id } },
        });
        expect(member.role).toBe('owner');
        expect(member.id).toMatch(/^[0-9a-f-]{36}$/);
        expect(member.version).toBe(1);
        migrate(scoped(upgradeSchema));
      } finally {
        await upgrade.$disconnect();
        rmSync(temporary, { recursive: true, force: true });
      }
    }, 60000);
    it('scopes reads and writes to current membership and blocks viewers from writes', async () => {
      expect(
        matchDTOSchema.parse(await repository.getMatch(actor, workspace, match))
          .workspaceId,
      ).toBe(workspace);
      await expect(
        repository.getMatch(stranger, workspace, match),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        repository.getMatch(actor, other, match),
      ).rejects.toMatchObject({ status: 404 });
      expect((await repository.getMatch(viewer, workspace, match)).id).toBe(
        match,
      );
      await expect(
        repository.createMatch(viewer, workspace, matchInput()),
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        repository.createMatch(actor, workspace, {
          ...matchInput(),
          leagueId: foreignLeague,
        }),
      ).rejects.toMatchObject({ status: 404 });
    });
    it('rejects cross-workspace relations at the PostgreSQL foreign-key boundary', async () => {
      await expect(
        db.match.create({
          data: {
            ...actorData(),
            leagueId: foreignLeague,
            homeTeam: 'A',
            awayTeam: 'B',
            matchDate: new Date(),
          },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
      await expect(
        db.player.create({
          data: {
            workspaceId: workspace,
            createdByAdminId: stranger,
            name: 'Invalid',
            normalizedName: 'invalid',
          },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
      const foreignPlayer = await db.player.create({
        data: { workspaceId: other, name: 'Other', normalizedName: 'other' },
      });
      await expect(
        db.betEntry.create({
          data: {
            ...actorData(),
            matchId: match,
            scoreOddId: odd,
            playerId: foreignPlayer.id,
            coins: 1n,
            multiplierSnapshot: 730n,
            scoreLabelSnapshot: '1-0',
          },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
      const second = await repository.createMatch(
        actor,
        workspace,
        matchInput('second'),
      );
      await expect(
        db.betEntry.create({
          data: {
            ...actorData(),
            matchId: second.id,
            scoreOddId: odd,
            playerId: player,
            coins: 1n,
            multiplierSnapshot: 730n,
            scoreLabelSnapshot: '1-0',
          },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });
    it('deduplicates provider identity within a workspace under concurrent inserts', async () => {
      const results = await Promise.allSettled(
        [0, 1].map(() =>
          repository.createMatch(actor, workspace, matchInput('concurrent')),
        ),
      );
      expect(results.filter((row) => row.status === 'fulfilled')).toHaveLength(
        1,
      );
      expect(
        await db.match.count({
          where: {
            workspaceId: workspace,
            provider: 'test-provider',
            externalId: 'concurrent',
          },
        }),
      ).toBe(1);
      await expect(
        repository.createMatch(actor, workspace, matchInput('concurrent')),
      ).rejects.toMatchObject({ status: 409 });
      await db.match.create({
        data: {
          workspaceId: other,
          homeTeam: 'A',
          awayTeam: 'B',
          matchDate: new Date(),
          provider: 'test-provider',
          externalId: 'concurrent',
        },
      });
      await repository.createMatch(actor, workspace, {
        ...matchInput('concurrent'),
        provider: 'another-provider',
      });
    });
    it('enforces money/score constraints and keeps independent bet snapshots', async () => {
      await expect(
        db.scoreOdd.create({
          data: {
            ...actorData(),
            matchId: match,
            homeScore: 1,
            awayScore: 0,
            multiplier: 1n,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
      await db.scoreOdd.create({
        data: {
          ...actorData(),
          matchId: match,
          isOtherScore: true,
          multiplier: 100n,
        },
      });
      await expect(
        db.scoreOdd.create({
          data: {
            ...actorData(),
            matchId: match,
            isOtherScore: true,
            multiplier: 100n,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
      await expect(
        db.scoreOdd.create({
          data: {
            ...actorData(),
            matchId: match,
            homeScore: null,
            awayScore: 2,
            multiplier: 100n,
          },
        }),
      ).rejects.toBeDefined();
      const betData = {
        ...actorData(),
        matchId: match,
        scoreOddId: odd,
        playerId: player,
        coins: 9223372036854775807n,
        multiplierSnapshot: 730n,
        scoreLabelSnapshot: '1-0',
      };
      await expect(
        db.betEntry.create({ data: { ...betData, coins: 0n } }),
      ).rejects.toBeDefined();
      await expect(
        db.betEntry.create({ data: { ...betData, multiplierScale: 10 } }),
      ).rejects.toBeDefined();
      const bet = await db.betEntry.create({ data: betData });
      await db.betEntry.create({ data: { ...betData, coins: 1n } });
      await db.scoreOdd.update({
        where: { id: odd },
        data: { multiplier: 999n },
      });
      const dto = betEntryToDTO(
        await db.betEntry.findUniqueOrThrow({ where: { id: bet.id } }),
      );
      expect(betEntryDTOSchema.parse(dto).coins).toBe('9223372036854775807');
      expect(dto.multiplierSnapshot).toBe('730');
      expect(() => JSON.stringify(dto)).not.toThrow();
      await expect(
        db.scoreOdd.delete({ where: { id: odd } }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });
    it('uses compare-and-swap version updates and returns the current snapshot on conflict', async () => {
      const created = await repository.createMatch(
        actor,
        workspace,
        matchInput('versioned'),
      );
      const results = await Promise.allSettled(
        ['first', 'second'].map((notes) =>
          repository.updateMatchNotes(actor, workspace, created.id, {
            notes,
            expectedVersion: 1,
          }),
        ),
      );
      expect(results.filter((row) => row.status === 'fulfilled')).toHaveLength(
        1,
      );
      const rejected = results.find(
        (row) => row.status === 'rejected',
      ) as PromiseRejectedResult;
      expect(rejected.reason).toMatchObject({
        status: 409,
        code: 'VERSION_CONFLICT',
        details: { current: { version: 2 } },
      });
      const row = await db.match.findUniqueOrThrow({
        where: { id: created.id },
      });
      expect(row.version).toBe(2);
      expect(row.updatedByAdminId).toBe(actor);
      expect(
        await db.auditEvent.count({
          where: { entityId: created.id, action: 'update' },
        }),
      ).toBe(1);
    });
    it('retains soft-deleted history but excludes it from normal reads', async () => {
      const created = await repository.createMatch(
        actor,
        workspace,
        matchInput('deleted'),
      );
      await db.match.update({
        where: { id: created.id },
        data: { deletedAt: new Date(), version: { increment: 1 } },
      });
      await expect(
        repository.getMatch(actor, workspace, created.id),
      ).rejects.toMatchObject({ status: 404 });
      expect(
        matchToDTO(
          await db.match.findUniqueOrThrow({ where: { id: created.id } }),
        ).deletedAt,
      ).not.toBeNull();
    });
    it('deduplicates report snapshots and job idempotency keys without running jobs', async () => {
      const report = {
        ...actorData(),
        reportDate: new Date('2026-12-07T00:00:00Z'),
        timezone: 'Asia/Ho_Chi_Minh',
        snapshotVersion: 'v1',
        generatedByAdminId: actor,
      };
      await db.dailyReportExport.create({ data: report });
      await expect(
        db.dailyReportExport.create({ data: report }),
      ).rejects.toMatchObject({ code: 'P2002' });
      await db.syncJob.create({
        data: {
          ...actorData(),
          type: 'fixtures',
          idempotencyKey: 'fixtures:1',
        },
      });
      await expect(
        db.syncJob.create({
          data: {
            ...actorData(),
            type: 'fixtures',
            idempotencyKey: 'fixtures:1',
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });
    it('serializes public account/session DTOs without hashes or tokens', async () => {
      const account = await db.adminAccount.findUniqueOrThrow({
        where: { id: actor },
      });
      expect(JSON.stringify(adminProfileToDTO(account))).not.toContain(
        'passwordHash',
      );
      const session = await db.session.create({
        data: {
          adminId: actor,
          accessTokenHash: 'hidden-access-hash',
          accessExpiresAt: new Date(Date.now() + 1000),
          expiresAt: new Date(Date.now() + 10000),
        },
      });
      const serialized = JSON.stringify(sessionInfoToDTO(session));
      expect(serialized).not.toContain('hidden-access-hash');
      expect(serialized).not.toContain('Token');
    });
  },
);
