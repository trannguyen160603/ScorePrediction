import { ReportRepository } from '@scoreprediction/db';
import { generateDailyReport } from '@scoreprediction/report';
export class DailyMatchReportService {
  constructor(private readonly repository: ReportRepository) {}
  async run(reportId: string, workspaceId: string) {
    const report = await this.repository.pending(reportId, workspaceId);
    if (report.status === 'completed') return;
    const generated = await generateDailyReport(report.snapshot, report.format);
    await this.repository.complete(
      reportId,
      workspaceId,
      generated.file,
      generated.csv,
    );
  }
}
