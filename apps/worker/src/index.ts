import { createFootballDataProvider } from '@scoreprediction/football-provider';
import {
  FixtureSyncRepository,
  PrismaClient,
  BusinessJobRepository,
  LifecycleRepository,
  ReportRepository,
} from '@scoreprediction/db';
import { FixtureSyncService } from './fixture-sync-service.js';
import { scheduleFootballJobs } from './schedule.js';
import { BusinessJobService } from './business-jobs.js';
import { startWorker } from './worker.js';

const provider = createFootballDataProvider(
  process.env.FOOTBALL_PROVIDER ?? 'mock',
);
if (process.argv.includes('--check')) {
  startWorker((message) => console.log(message), {
    footballProvider: provider,
  }).stop();
} else {
  const db = new PrismaClient();
  const repository = new FixtureSyncRepository(db);
  const service = new FixtureSyncService(
    repository,
    provider,
    (message) => console.log(message),
    () => new Date(),
    provider.id === 'football-data' ? 25_000 : 10_000,
  );
  const reports = new ReportRepository(db);
  const business = new BusinessJobService(
    new BusinessJobRepository(db),
    new LifecycleRepository(db),
    reports,
    (message) => console.log(message),
  );
  let lastDailyBucket = -1;
  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.once(signal, () => {
      stopping = true;
    });
  console.log(
    JSON.stringify({
      event: 'worker.started',
      provider: provider.id,
      jobsRegistered: 5,
    }),
  );
  try {
    while (!stopping) {
      const dailyBucket = Math.floor(Date.now() / 60_000);
      if (dailyBucket !== lastDailyBucket) {
        await reports.scheduleDaily();
        lastDailyBucket = dailyBucket;
      }
      if (await business.runOne()) continue;
      await scheduleFootballJobs(
        repository,
        provider.id,
        Date.now(),
        Boolean(process.env.FOOTBALL_DATA_API_KEY?.trim()),
      );
      if (!(await service.runOne()))
        await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  } finally {
    await db.$disconnect();
  }
}
