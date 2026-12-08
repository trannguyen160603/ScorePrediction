import {
  BusinessJobRepository,
  LifecycleRepository,
  ReportRepository,
} from '@scoreprediction/db';
import { DailyMatchReportService } from './daily-match-report-service.js';
export class BusinessJobService {
  private readonly reports: DailyMatchReportService;
  constructor(
    private readonly jobs: BusinessJobRepository,
    private readonly lifecycle: LifecycleRepository,
    private readonly repository: ReportRepository,
    private readonly log: (s: string) => void,
  ) {
    this.reports = new DailyMatchReportService(repository);
  }
  async runOne() {
    const job = await this.jobs.claim();
    if (!job) return false;
    const payload = job.payload as { reportId?: string } | null;
    try {
      if (job.type === 'settlement') await this.lifecycle.automatic(job);
      else {
        if (!payload?.reportId) throw new Error('INVALID_JOB');
        await this.reports.run(payload.reportId, job.workspaceId);
      }
      await this.jobs.finish(job.id);
      this.log(
        JSON.stringify({
          event: 'business.completed',
          jobId: job.id,
          type: job.type,
        }),
      );
    } catch {
      if (job.type === 'dailyReport' && payload?.reportId)
        await this.repository.failed(payload.reportId, job.workspaceId);
      await this.jobs.fail(job);
      this.log(
        JSON.stringify({
          event: 'business.failed',
          jobId: job.id,
          type: job.type,
        }),
      );
    }
    return true;
  }
}
