import type { ApiErrorCode } from '@scoreprediction/contracts';
import { Prisma, PrismaClient, type Role } from '@prisma/client';
import { can, type Permission } from '@scoreprediction/domain';
import {
  hashPassword,
  newToken,
  tokenHash,
  verifyPassword,
} from './security.js';

export class ServiceError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ApiErrorCode,
    public readonly details?: Record<string, unknown>,
  ) {
    super(code);
  }
}
const publicAdmin = { id: true, email: true, displayName: true } as const;
const ACCESS_MS = 15 * 60_000;
const SESSION_MS = 30 * 24 * 60 * 60_000;
type Tx = Prisma.TransactionClient;
export type Identity = { adminId: string; sessionId: string };

export class AuthRepository {
  private dummyHash = hashPassword(newToken());
  constructor(private readonly db: PrismaClient) {}

  // Retry serialization conflicts for member/admin writes; authorization is checked inside each transaction.
  private async serial<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    for (let i = 0; ; i++) {
      try {
        return await this.db.$transaction(work, {
          isolationLevel: 'Serializable',
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034' &&
          i < 3
        )
          continue;
        throw error;
      }
    }
  }
  private async audit(
    tx: Tx,
    action: string,
    actorId: string,
    entityId: string,
    workspaceId?: string,
    before?: Prisma.InputJsonObject,
    after?: Prisma.InputJsonObject,
  ) {
    await tx.auditEvent.create({
      data: {
        action,
        entityType: action.startsWith('workspace') ? 'workspace' : 'session',
        updatedByAdminId: actorId,
        summary: action,
        actorId,
        entityId,
        ...(workspaceId ? { workspaceId } : {}),
        ...(before ? { before } : {}),
        ...(after ? { after } : {}),
      },
    });
  }
  private async issue(tx: Tx, adminId: string) {
    const accessToken = newToken(),
      refreshToken = newToken();
    const accessExpiresAt = new Date(Date.now() + ACCESS_MS),
      expiresAt = new Date(Date.now() + SESSION_MS);
    const session = await tx.session.create({
      data: {
        adminId,
        accessTokenHash: tokenHash(accessToken),
        updatedByAdminId: adminId,
        accessExpiresAt,
        expiresAt,
        refreshTokens: { create: { tokenHash: tokenHash(refreshToken) } },
      },
    });
    return {
      session,
      tokens: {
        accessToken,
        refreshToken,
        accessExpiresAt: accessExpiresAt.toISOString(),
        refreshExpiresAt: expiresAt.toISOString(),
      },
    };
  }
  async createAdmin(email: string, displayName: string, password: string) {
    const passwordHash = await hashPassword(password);
    return this.db.$transaction(async (tx) => {
      const admin = await tx.adminAccount.create({
        data: { email, displayName, passwordHash },
        select: publicAdmin,
      });
      await this.audit(tx, 'admin.bootstrap', admin.id, admin.id);
      return admin;
    });
  }
  async login(email: string, password: string) {
    const admin = await this.db.adminAccount.findUnique({
      where: { email, deletedAt: null },
    });
    const valid = await verifyPassword(
      password,
      admin?.passwordHash ?? (await this.dummyHash),
    );
    if (!admin || !valid) throw new ServiceError(401, 'INVALID_CREDENTIALS');
    return this.db.$transaction(async (tx) => {
      await tx.adminAccount.update({
        where: { id: admin.id },
        data: {
          lastSeenAt: new Date(),
          updatedByAdminId: admin.id,
          version: { increment: 1 },
        },
      });
      const { session, tokens } = await this.issue(tx, admin.id);
      await this.audit(tx, 'auth.login', admin.id, session.id);
      return {
        admin: {
          id: admin.id,
          email: admin.email,
          displayName: admin.displayName,
        },
        tokens,
      };
    });
  }
  async authenticate(accessToken: string): Promise<Identity> {
    const session = await this.db.session.findUnique({
      where: {
        accessTokenHash: tokenHash(accessToken),
        admin: { deletedAt: null },
      },
    });
    if (
      !session ||
      session.revokedAt ||
      session.accessExpiresAt <= new Date() ||
      session.expiresAt <= new Date()
    )
      throw new ServiceError(401, 'UNAUTHENTICATED');
    return { adminId: session.adminId, sessionId: session.id };
  }
  async refresh(refreshToken: string) {
    // A replay must COMMIT the family revocation; do not throw inside this transaction.
    const result = await this.db.$transaction(async (tx) => {
      const old = await tx.refreshToken.findUnique({
        where: {
          tokenHash: tokenHash(refreshToken),
          session: { admin: { deletedAt: null } },
        },
        include: { session: { include: { admin: { select: publicAdmin } } } },
      });
      if (!old || old.session.revokedAt || old.session.expiresAt <= new Date())
        return null;
      const claimed = await tx.refreshToken.updateMany({
        where: { id: old.id, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      if (claimed.count !== 1) {
        await tx.session.updateMany({
          where: { id: old.sessionId, revokedAt: null },
          data: {
            revokedAt: new Date(),
            version: { increment: 1 },
            updatedByAdminId: old.session.adminId,
          },
        });
        await this.audit(
          tx,
          'auth.refresh_reuse_revoke',
          old.session.adminId,
          old.sessionId,
        );
        return null;
      }
      const accessToken = newToken(),
        nextRefresh = newToken();
      const accessExpiresAt = new Date(Date.now() + ACCESS_MS);
      const updated = await tx.session.updateMany({
        where: { id: old.sessionId, revokedAt: null },
        data: {
          accessTokenHash: tokenHash(accessToken),
          accessExpiresAt,
          version: { increment: 1 },
          updatedByAdminId: old.session.adminId,
        },
      });
      if (updated.count !== 1) return null;
      await tx.refreshToken.create({
        data: { sessionId: old.sessionId, tokenHash: tokenHash(nextRefresh) },
      });
      await this.audit(tx, 'auth.refresh', old.session.adminId, old.sessionId);
      return {
        admin: old.session.admin,
        tokens: {
          accessToken,
          refreshToken: nextRefresh,
          accessExpiresAt: accessExpiresAt.toISOString(),
          refreshExpiresAt: old.session.expiresAt.toISOString(),
        },
      };
    });
    if (!result) throw new ServiceError(401, 'INVALID_REFRESH_TOKEN');
    return result;
  }
  async revoke(actor: Identity, sessionId: string) {
    await this.db.$transaction(async (tx) => {
      const updated = await tx.session.updateMany({
        where: { id: sessionId, adminId: actor.adminId, revokedAt: null },
        data: {
          revokedAt: new Date(),
          version: { increment: 1 },
          updatedByAdminId: actor.adminId,
        },
      });
      if (!updated.count) throw new ServiceError(404, 'NOT_FOUND');
      await this.audit(tx, 'auth.revoke', actor.adminId, sessionId);
    });
  }
  async sessions(adminId: string) {
    return this.db.session.findMany({
      where: { adminId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        createdAt: true,
        accessExpiresAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
  async me(adminId: string) {
    return this.db.adminAccount.findUniqueOrThrow({
      where: { id: adminId },
      select: publicAdmin,
    });
  }
  async workspaces(adminId: string) {
    const members = await this.db.membership.findMany({
      where: { adminId, deletedAt: null, workspace: { deletedAt: null } },
      include: { workspace: true },
      orderBy: { createdAt: 'asc' },
    });
    return members.map(({ workspace, role }) => ({ ...workspace, role }));
  }
  async createWorkspace(adminId: string, name: string, timezone = 'UTC') {
    return this.db.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({
        data: {
          name,
          timezone,
          createdByAdminId: adminId,
          updatedByAdminId: adminId,
          memberships: {
            create: { adminId, role: 'owner', updatedByAdminId: adminId },
          },
        },
      });
      await this.audit(
        tx,
        'workspace.create',
        adminId,
        workspace.id,
        workspace.id,
      );
      return { ...workspace, role: 'owner' as const };
    });
  }
  private async member(
    tx: Tx,
    adminId: string,
    workspaceId: string,
    permission?: Permission,
  ) {
    const membership = await tx.membership.findUnique({
      where: {
        workspaceId_adminId: { workspaceId, adminId },
        deletedAt: null,
        workspace: { deletedAt: null },
      },
    });
    if (!membership) throw new ServiceError(404, 'NOT_FOUND');
    if (permission && !can(membership.role, permission))
      throw new ServiceError(403, 'FORBIDDEN');
    return membership;
  }
  async requireMembership(
    adminId: string,
    workspaceId: string,
    permission?: Permission,
  ) {
    return this.member(this.db, adminId, workspaceId, permission);
  }
  async workspace(adminId: string, workspaceId: string) {
    return this.db.$transaction(async (tx) => {
      const membership = await this.member(tx, adminId, workspaceId);
      return {
        ...(await tx.workspace.findUniqueOrThrow({
          where: { id: workspaceId },
        })),
        role: membership.role,
      };
    });
  }
  async admins(adminId: string, workspaceId: string) {
    return this.db.$transaction(async (tx) => {
      await this.member(tx, adminId, workspaceId);
      return tx.membership.findMany({
        where: { workspaceId, deletedAt: null, admin: { deletedAt: null } },
        select: { role: true, version: true, admin: { select: publicAdmin } },
        orderBy: { createdAt: 'asc' },
      });
    });
  }
  async invite(
    adminId: string,
    workspaceId: string,
    email: string,
    role: 'admin' | 'viewer',
  ) {
    const token = newToken();
    return this.serial(async (tx) => {
      await this.member(tx, adminId, workspaceId, 'manageMembers');
      const existing = await tx.adminAccount.findUnique({
        where: { email },
        select: { id: true },
      });
      if (
        existing &&
        (await tx.membership.findUnique({
          where: { workspaceId_adminId: { workspaceId, adminId: existing.id } },
        }))
      )
        throw new ServiceError(409, 'ALREADY_MEMBER');
      // Reissuing an invitation invalidates earlier unaccepted links for this email/workspace.
      await tx.invitation.deleteMany({
        where: { workspaceId, email, acceptedAt: null },
      });
      const invitation = await tx.invitation.create({
        data: {
          workspaceId,
          email,
          role,
          tokenHash: tokenHash(token),
          expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
        },
      });
      await this.audit(
        tx,
        'workspace.invite',
        adminId,
        invitation.id,
        workspaceId,
        undefined,
        { email, role },
      );
      return {
        id: invitation.id,
        email,
        role,
        expiresAt: invitation.expiresAt,
        invitationToken: token,
      };
    });
  }
  async accept(token: string, password: string, displayName: string) {
    const invitation = await this.db.invitation.findUnique({
      where: { tokenHash: tokenHash(token) },
    });
    if (
      !invitation ||
      invitation.acceptedAt ||
      invitation.expiresAt <= new Date() ||
      invitation.role === 'owner'
    )
      throw new ServiceError(400, 'INVALID_INVITATION');
    const existing = await this.db.adminAccount.findUnique({
      where: { email: invitation.email },
    });
    if (existing?.deletedAt) throw new ServiceError(400, 'INVALID_INVITATION');
    if (existing && !(await verifyPassword(password, existing.passwordHash)))
      throw new ServiceError(401, 'INVALID_CREDENTIALS');
    const passwordHash =
      existing?.passwordHash ?? (await hashPassword(password));
    return this.serial(async (tx) => {
      const claimed = await tx.invitation.updateMany({
        where: {
          id: invitation.id,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { acceptedAt: new Date() },
      });
      if (!claimed.count) throw new ServiceError(400, 'INVALID_INVITATION');
      const admin = existing
        ? await tx.adminAccount.findUniqueOrThrow({
            where: { id: existing.id },
            select: publicAdmin,
          })
        : await tx.adminAccount.create({
            data: { email: invitation.email, displayName, passwordHash },
            select: publicAdmin,
          });
      await tx.membership.create({
        data: {
          workspaceId: invitation.workspaceId,
          adminId: admin.id,
          role: invitation.role,
          updatedByAdminId: admin.id,
        },
      });
      await this.audit(
        tx,
        'workspace.invite_accept',
        admin.id,
        invitation.id,
        invitation.workspaceId,
        undefined,
        { role: invitation.role },
      );
      const { tokens } = await this.issue(tx, admin.id);
      return { admin, tokens };
    });
  }
  async changeRole(
    actorId: string,
    workspaceId: string,
    targetId: string,
    role: 'admin' | 'viewer',
    expectedVersion: number,
  ) {
    return this.serial(async (tx) => {
      await this.member(tx, actorId, workspaceId, 'manageMembers');
      const target = await this.member(tx, targetId, workspaceId);
      // Owner transfer/removal is deliberately excluded; the workspace always retains its owner.
      if (target.role === 'owner')
        throw new ServiceError(403, 'OWNER_PROTECTED');
      if (target.version !== expectedVersion)
        throw new ServiceError(409, 'VERSION_CONFLICT', {
          current: { role: target.role, version: target.version },
          submitted: { role, expectedVersion },
        });
      const member = await tx.membership.update({
        where: { workspaceId_adminId: { workspaceId, adminId: targetId } },
        data: { role, version: { increment: 1 }, updatedByAdminId: actorId },
        select: { adminId: true, role: true, version: true },
      });
      await this.audit(
        tx,
        'workspace.role_change',
        actorId,
        targetId,
        workspaceId,
        { role: target.role },
        { role },
      );
      return member;
    });
  }
}
export { PrismaClient, Prisma };
export type { Role };
