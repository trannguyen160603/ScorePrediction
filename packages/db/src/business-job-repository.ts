import { type PrismaClient } from '@prisma/client';
import { serialTransaction } from './operations-repository.js';
export class BusinessJobRepository {
  constructor(private readonly db: PrismaClient) {}
  async claim() {
    const now = new Date();
    await this.db.syncJob.updateMany({
      where: {
        type: { in: ['settlement', 'dailyReport'] },
        status: 'running',
        lockedAt: { lt: new Date(now.getTime() - 600_000) },
      },
      data: { status: 'queued', lockedAt: null },
    });
    return serialTransaction(this.db, async (tx) => {
      const job = await tx.syncJob.findFirst({
        where: {
          type: { in: ['settlement', 'dailyReport'] },
          status: 'queued',
          availableAt: { lte: now },
          workspace: { deletedAt: null },
        },
        orderBy: { createdAt: 'asc' },
      });
      if (!job) return null;
      const claimed = await tx.syncJob.updateMany({
        where: { id: job.id, status: 'queued', version: job.version },
        data: {
          status: 'running',
          attempts: { increment: 1 },
          lockedAt: now,
          version: { increment: 1 },
        },
      });
      return claimed.count ? { ...job, attempts: job.attempts + 1 } : null;
    });
  }
  async finish(id: string) {
    await this.db.syncJob.update({
      where: { id },
      data: {
        status: 'completed',
        lockedAt: null,
        finishedAt: new Date(),
        lastErrorCode: null,
        version: { increment: 1 },
      },
    });
  }
  async fail(job: { id: string; attempts: number; maxAttempts: number }) {
    const retry = job.attempts < job.maxAttempts;
    await this.db.syncJob.update({
      where: { id: job.id },
      data: {
        status: retry ? 'queued' : 'deadLetter',
        availableAt: new Date(
          Date.now() + Math.min(300_000, 1000 * 2 ** job.attempts),
        ),
        lockedAt: null,
        lastErrorCode: 'BUSINESS_JOB_FAILED',
        finishedAt: retry ? null : new Date(),
        version: { increment: 1 },
      },
    });
  }
}
