import { Prisma, type PrismaClient } from '@prisma/client';
import { can } from '@scoreprediction/domain';
import {
  createMatchInputSchema,
  updateMatchNotesInputSchema,
  type CreateMatchInput,
} from '@scoreprediction/contracts';
import { matchToDTO } from './domain-mappers.js';
import { ServiceError } from './repository.js';

type Tx = Prisma.TransactionClient;

// Foundation for later CRUD routes. Every public operation requires actor + workspace.
export class WorkspaceRepository {
  constructor(private readonly db: PrismaClient) {}

  private async serial<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.$transaction(work, {
          isolationLevel: 'Serializable',
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034' &&
          attempt < 3
        )
          continue;
        throw error;
      }
    }
  }

  private async authorized(
    tx: Tx,
    actorId: string,
    workspaceId: string,
    write = false,
  ) {
    const membership = await tx.membership.findFirst({
      where: {
        adminId: actorId,
        workspaceId,
        deletedAt: null,
        admin: { deletedAt: null },
        workspace: { deletedAt: null },
      },
    });
    if (!membership) throw new ServiceError(404, 'NOT_FOUND');
    if (write && !can(membership.role, 'editSensitive'))
      throw new ServiceError(403, 'FORBIDDEN');
  }
  async getMatch(actorId: string, workspaceId: string, id: string) {
    return this.db.$transaction(async (tx) => {
      await this.authorized(tx, actorId, workspaceId);
      const row = await tx.match.findFirst({
        where: { workspaceId, id, deletedAt: null },
      });
      if (!row) throw new ServiceError(404, 'NOT_FOUND');
      return matchToDTO(row);
    });
  }
  async createMatch(
    actorId: string,
    workspaceId: string,
    input: CreateMatchInput,
  ) {
    const data = createMatchInputSchema.parse(input);
    try {
      return await this.serial(async (tx) => {
        await this.authorized(tx, actorId, workspaceId, true);
        if (
          data.leagueId &&
          !(await tx.league.findFirst({
            where: { id: data.leagueId, workspaceId, deletedAt: null },
          }))
        )
          throw new ServiceError(404, 'NOT_FOUND');
        for (const id of [data.homeTeamId, data.awayTeamId]) {
          if (
            id &&
            !(await tx.team.findFirst({
              where: { id, workspaceId, deletedAt: null },
            }))
          )
            throw new ServiceError(404, 'NOT_FOUND');
        }
        const row = await tx.match.create({
          data: {
            ...data,
            matchDate: new Date(data.matchDate),
            workspaceId,
            createdByAdminId: actorId,
            updatedByAdminId: actorId,
          },
        });
        await tx.auditEvent.create({
          data: {
            workspaceId,
            actorId,
            updatedByAdminId: actorId,
            action: 'create',
            entityType: 'match',
            entityId: row.id,
            summary: 'match.created',
            after: { version: row.version },
          },
        });
        return matchToDTO(row);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ServiceError(409, 'CONFLICT');
      throw error;
    }
  }
  async updateMatchNotes(
    actorId: string,
    workspaceId: string,
    id: string,
    input: { notes: string | null; expectedVersion: number },
  ) {
    const data = updateMatchNotesInputSchema.parse(input);
    // The conditional UPDATE guarantees a single winner without trusting the earlier read.
    return this.serial(async (tx) => {
      await this.authorized(tx, actorId, workspaceId, true);
      const before = await tx.match.findFirst({
        where: { workspaceId, id, deletedAt: null },
      });
      if (!before) throw new ServiceError(404, 'NOT_FOUND');
      const result = await tx.match.updateMany({
        where: {
          workspaceId,
          id,
          version: data.expectedVersion,
          deletedAt: null,
        },
        data: {
          notes: data.notes,
          version: { increment: 1 },
          updatedByAdminId: actorId,
        },
      });
      const current = await tx.match.findFirstOrThrow({
        where: { workspaceId, id },
      });
      if (!result.count)
        throw new ServiceError(409, 'VERSION_CONFLICT', {
          current: matchToDTO(current),
          submitted: data,
        });
      await tx.auditEvent.create({
        data: {
          workspaceId,
          actorId,
          updatedByAdminId: actorId,
          action: 'update',
          entityType: 'match',
          entityId: id,
          summary: 'match.notes_updated',
          before: { notes: before.notes, version: before.version },
          after: { notes: current.notes, version: current.version },
        },
      });
      return matchToDTO(current);
    });
  }
}
