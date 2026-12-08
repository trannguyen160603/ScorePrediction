import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuthRepository, PrismaClient, tokenHash } from '@scoreprediction/db';
import type { AuthResponse } from '@scoreprediction/contracts';
import type { Permission } from '@scoreprediction/domain';
import { buildApp } from '../src/app.js';
import { createGuards } from '../src/auth/guards.js';

const run = process.env.RUN_DB_TESTS === '1';
describe.skipIf(!run)('Auth API with isolated PostgreSQL schema', () => {
  const schema = 'auth_test_' + randomUUID().replaceAll('-', '');
  const baseUrl = process.env.DATABASE_URL!;
  const url = new URL(
    baseUrl || 'postgresql://unused:unused@localhost:5432/unused',
  );
  url.searchParams.set('schema', schema);
  const adminDb = new PrismaClient({ datasourceUrl: baseUrl });
  const db = new PrismaClient({ datasourceUrl: url.toString() });
  const repository = new AuthRepository(db);
  const app = buildApp({}, repository);
  const guards = createGuards(repository);
  // These routes exist ONLY in this test process. They exercise the same middleware
  // intended for future match mutations, without implementing step 10 endpoints.
  for (const permission of [
    'lock',
    'settle',
    'reopen',
    'editSensitive',
  ] as Permission[]) {
    app.post(
      `/guard-test/:workspaceId/${permission}`,
      { preHandler: [guards.authenticate, guards.workspace(permission)] },
      async (_, reply) => reply.code(204).send(),
    );
  }
  const password = 'Test-password-123456';
  let owner: AuthResponse,
    outsider: AuthResponse,
    viewer: AuthResponse,
    member: AuthResponse;
  let workspace: { id: string }, otherWorkspace: { id: string };
  const headers = (auth: AuthResponse) => ({
    authorization: `Bearer ${auth.tokens.accessToken}`,
  });
  const login = async (email: string) => {
    const result = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { email, password },
      remoteAddress: randomUUID(),
    });
    expect(result.statusCode).toBe(200);
    return result.json<AuthResponse>();
  };
  async function invite(email: string, role: 'admin' | 'viewer') {
    const response = await app.inject({
      method: 'POST',
      url: `/v1/workspaces/${workspace.id}/invitations`,
      headers: headers(owner),
      payload: { email, role },
    });
    expect(response.statusCode).toBe(201);
    return response.json<{ invitationToken: string; id: string }>();
  }
  async function accept(invitationToken: string) {
    const response = await app.inject({
      method: 'POST',
      url: '/v1/invitations/accept',
      payload: {
        token: invitationToken,
        password,
        displayName: 'Invited admin',
      },
      remoteAddress: randomUUID(),
    });
    expect(response.statusCode).toBe(200);
    return response.json<AuthResponse>();
  }
  beforeAll(async () => {
    await adminDb.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    execFileSync(
      'pnpm',
      [
        '--filter',
        '@scoreprediction/db',
        'exec',
        'prisma',
        'migrate',
        'deploy',
      ],
      { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: 'pipe' },
    );
    await app.ready();
    execFileSync('pnpm', ['--filter', '@scoreprediction/db', 'admin:create'], {
      env: {
        ...process.env,
        DATABASE_URL: url.toString(),
        BOOTSTRAP_EMAIL: 'owner@example.test',
        BOOTSTRAP_DISPLAY_NAME: 'Owner',
        BOOTSTRAP_PASSWORD: password,
      },
      stdio: 'pipe',
    });
    await repository.createAdmin('other@example.test', 'Other', password);
    owner = await login('OWNER@example.test');
    outsider = await login('other@example.test');
    workspace = (
      await app.inject({
        method: 'POST',
        url: '/v1/workspaces',
        headers: headers(owner),
        payload: { name: 'First workspace' },
      })
    ).json();
    otherWorkspace = (
      await app.inject({
        method: 'POST',
        url: '/v1/workspaces',
        headers: headers(outsider),
        payload: { name: 'Other workspace' },
      })
    ).json();
    member = await accept(
      (await invite('member@example.test', 'admin')).invitationToken,
    );
    viewer = await accept(
      (await invite('viewer@example.test', 'viewer')).invitationToken,
    );
  }, 60000);
  afterAll(async () => {
    await app.close();
    await db.$disconnect();
    if (/^auth_test_[a-f0-9]{32}$/.test(schema))
      await adminDb.$executeRawUnsafe(
        `DROP SCHEMA IF EXISTS "${schema}" CASCADE`,
      );
    await adminDb.$disconnect();
  });
  it('requires valid bearer auth and returns only safe identity fields', async () => {
    expect((await app.inject('/v1/me')).statusCode).toBe(401);
    expect(
      (
        await app.inject({
          url: '/v1/me',
          headers: { authorization: 'Bearer invalid' },
        })
      ).statusCode,
    ).toBe(401);
    const response = await app.inject({
      url: '/v1/me',
      headers: headers(owner),
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().admin).toEqual(owner.admin);
    expect(response.body).not.toContain('passwordHash');
    expect(response.headers['cache-control']).toBe('no-store');
  });
  it('uses generic login errors, validates input and limits brute force', async () => {
    for (const email of ['owner@example.test', 'missing@example.test']) {
      const result = await app.inject({
        method: 'POST',
        url: '/v1/auth/login',
        payload: { email, password: 'incorrect' },
      });
      expect(result.statusCode).toBe(401);
      expect(result.json().code).toBe('INVALID_CREDENTIALS');
    }
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/auth/login',
          payload: { email: 'bad' },
        })
      ).statusCode,
    ).toBe(400);
    let last;
    for (let i = 0; i < 11; i++)
      last = await app.inject({
        method: 'POST',
        url: '/v1/auth/login',
        payload: {},
        remoteAddress: '192.0.2.9',
      });
    expect(last!.statusCode).toBe(429);
  }, 15000);
  it('shares workspace data only with members and rejects cross-tenant IDs', async () => {
    for (const auth of [owner, member, viewer]) {
      const result = await app.inject({
        url: `/v1/workspaces/${workspace.id}`,
        headers: headers(auth),
      });
      expect(result.statusCode).toBe(200);
      expect(result.json().name).toBe('First workspace');
    }
    const members = await app.inject({
      url: `/v1/workspaces/${workspace.id}/admins`,
      headers: headers(member),
    });
    expect(members.json()).toHaveLength(3);
    expect(members.body).not.toContain('passwordHash');
    for (const url of [
      `/v1/workspaces/${workspace.id}`,
      `/v1/workspaces/${workspace.id}/admins`,
    ])
      expect(
        (await app.inject({ url, headers: headers(outsider) })).statusCode,
      ).toBe(404);
    expect(
      (
        await app.inject({
          url: `/v1/workspaces/${otherWorkspace.id}`,
          headers: headers(owner),
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({ url: '/v1/workspaces', headers: headers(viewer) })
      ).json(),
    ).toHaveLength(1);
  });
  it('enforces owner/admin/viewer permissions for all sensitive action guards', async () => {
    for (const permission of ['lock', 'settle', 'reopen', 'editSensitive']) {
      const url = `/guard-test/${workspace.id}/${permission}`;
      for (const auth of [owner, member])
        expect(
          (await app.inject({ method: 'POST', url, headers: headers(auth) }))
            .statusCode,
        ).toBe(204);
      expect(
        (await app.inject({ method: 'POST', url, headers: headers(viewer) }))
          .statusCode,
      ).toBe(403);
      expect(
        (await app.inject({ method: 'POST', url, headers: headers(outsider) }))
          .statusCode,
      ).toBe(404);
    }
    for (const auth of [viewer, member])
      expect(
        (
          await app.inject({
            method: 'POST',
            url: `/v1/workspaces/${workspace.id}/invitations`,
            headers: headers(auth),
            payload: { email: 'new@example.test', role: 'admin' },
          })
        ).statusCode,
      ).toBe(403);
  });
  it('changes roles with optimistic locking and applies changes to active sessions', async () => {
    const url = `/v1/workspaces/${workspace.id}/admins/${member.admin.id}/role`;
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url,
          headers: headers(viewer),
          payload: { role: 'viewer', expectedVersion: 1 },
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url,
          headers: headers(owner),
          payload: { role: 'viewer', expectedVersion: 1 },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: `/guard-test/${workspace.id}/settle`,
          headers: headers(member),
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url,
          headers: headers(owner),
          payload: { role: 'admin', expectedVersion: 1 },
        })
      ).statusCode,
    ).toBe(409);
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: `/v1/workspaces/${workspace.id}/admins/${owner.admin.id}/role`,
          headers: headers(owner),
          payload: { role: 'admin', expectedVersion: 1 },
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url,
          headers: headers(owner),
          payload: { role: 'owner', expectedVersion: 2 },
        })
      ).statusCode,
    ).toBe(400);
  });
  it('rotates tokens, invalidates old access and revokes the family on refresh replay', async () => {
    const first = await login('owner@example.test');
    const rotated = await app.inject({
      method: 'POST',
      url: '/v1/auth/refresh',
      payload: { refreshToken: first.tokens.refreshToken },
    });
    expect(rotated.statusCode).toBe(200);
    const next = rotated.json<AuthResponse>();
    expect(next.tokens.refreshToken).not.toBe(first.tokens.refreshToken);
    expect(
      (await app.inject({ url: '/v1/me', headers: headers(first) })).statusCode,
    ).toBe(401);
    expect(
      (await app.inject({ url: '/v1/me', headers: headers(next) })).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/auth/refresh',
          payload: { refreshToken: first.tokens.refreshToken },
        })
      ).statusCode,
    ).toBe(401);
    expect(
      (await app.inject({ url: '/v1/me', headers: headers(next) })).statusCode,
    ).toBe(401);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/auth/refresh',
          payload: { refreshToken: next.tokens.refreshToken },
        })
      ).statusCode,
    ).toBe(401);
  });
  it('serializes simultaneous refreshes and revokes on concurrent replay', async () => {
    const first = await login('owner@example.test');
    const results = await Promise.all(
      [0, 1].map(() =>
        app.inject({
          method: 'POST',
          url: '/v1/auth/refresh',
          payload: { refreshToken: first.tokens.refreshToken },
          remoteAddress: randomUUID(),
        }),
      ),
    );
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 401]);
    const winner = results
      .find((r) => r.statusCode === 200)!
      .json<AuthResponse>();
    expect(
      (await app.inject({ url: '/v1/me', headers: headers(winner) }))
        .statusCode,
    ).toBe(401);
  });
  it('revokes only own sessions and rejects expired sessions', async () => {
    const first = await login('owner@example.test');
    const sessions = await app.inject({
      url: '/v1/auth/sessions',
      headers: headers(first),
    });
    const session = await db.session.findUniqueOrThrow({
      where: { accessTokenHash: tokenHash(first.tokens.accessToken) },
    });
    expect(sessions.body).not.toContain('TokenHash');
    expect(
      (
        await app.inject({
          method: 'DELETE',
          url: `/v1/auth/sessions/${session.id}`,
          headers: headers(outsider),
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: 'DELETE',
          url: `/v1/auth/sessions/${session.id}`,
          headers: headers(owner),
        })
      ).statusCode,
    ).toBe(204);
    expect(
      (await app.inject({ url: '/v1/me', headers: headers(first) })).statusCode,
    ).toBe(401);
    const expired = await login('owner@example.test');
    await db.session.update({
      where: { accessTokenHash: tokenHash(expired.tokens.accessToken) },
      data: { accessExpiresAt: new Date(0), expiresAt: new Date(0) },
    });
    expect(
      (await app.inject({ url: '/v1/me', headers: headers(expired) }))
        .statusCode,
    ).toBe(401);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/auth/refresh',
          payload: { refreshToken: expired.tokens.refreshToken },
          remoteAddress: randomUUID(),
        })
      ).statusCode,
    ).toBe(401);
  });
  it('logout immediately revokes access and refresh tokens', async () => {
    const first = await login('owner@example.test');
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/auth/logout',
          headers: headers(first),
        })
      ).statusCode,
    ).toBe(204);
    expect(
      (await app.inject({ url: '/v1/me', headers: headers(first) })).statusCode,
    ).toBe(401);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/auth/refresh',
          payload: { refreshToken: first.tokens.refreshToken },
          remoteAddress: randomUUID(),
        })
      ).statusCode,
    ).toBe(401);
  });
  it('rejects expired, replaced and already accepted invitations and verifies existing accounts', async () => {
    const old = await invite('pending@example.test', 'viewer');
    const fresh = await invite('pending@example.test', 'viewer');
    const attempt = (token: string, suppliedPassword = password) =>
      app.inject({
        method: 'POST',
        url: '/v1/invitations/accept',
        payload: { token, password: suppliedPassword, displayName: 'Pending' },
        remoteAddress: randomUUID(),
      });
    expect((await attempt(old.invitationToken)).statusCode).toBe(400);
    await db.invitation.update({
      where: { id: fresh.id },
      data: { expiresAt: new Date(0) },
    });
    expect((await attempt(fresh.invitationToken)).statusCode).toBe(400);
    const valid = await invite('existing@example.test', 'admin');
    await repository.createAdmin('existing@example.test', 'Existing', password);
    expect(
      (await attempt(valid.invitationToken, 'wrong-password-123')).statusCode,
    ).toBe(401);
    expect((await attempt(valid.invitationToken)).statusCode).toBe(200);
    expect((await attempt(valid.invitationToken)).statusCode).toBe(400);
  });
  it('stores only token digests and audits login/invite/role/revoke without secrets', async () => {
    const records = await db.session.findMany();
    expect(records.every((s) => /^[a-f0-9]{64}$/.test(s.accessTokenHash))).toBe(
      true,
    );
    expect(
      (await db.refreshToken.findMany()).every((s) =>
        /^[a-f0-9]{64}$/.test(s.tokenHash),
      ),
    ).toBe(true);
    const events = await db.auditEvent.findMany();
    expect(events.map((e) => e.action)).toEqual(
      expect.arrayContaining([
        'auth.login',
        'workspace.invite',
        'workspace.role_change',
        'auth.revoke',
        'auth.refresh_reuse_revoke',
      ]),
    );
    const serialized = JSON.stringify(events);
    expect(serialized).not.toContain(password);
    expect(serialized).not.toContain(owner.tokens.accessToken);
    expect(serialized).not.toContain(owner.tokens.refreshToken);
  });
});
