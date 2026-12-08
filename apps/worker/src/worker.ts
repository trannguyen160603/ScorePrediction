import {
  createFootballDataProvider,
  type FootballDataProvider,
} from '@scoreprediction/football-provider';

// Lightweight lifecycle probe for --check. The durable job runner is composed in index.ts.
export interface WorkerDependencies {
  readonly footballProvider?: FootballDataProvider;
}

export function startWorker(
  log: (message: string) => void,
  dependencies: WorkerDependencies = {},
) {
  const footballProvider =
    dependencies.footballProvider ?? createFootballDataProvider();
  log(JSON.stringify({ event: 'worker.started', jobsRegistered: 0 }));
  const keepAlive = setInterval(() => {}, 60_000);
  return {
    footballProvider,
    stop() {
      clearInterval(keepAlive);
      log(JSON.stringify({ event: 'worker.stopped' }));
    },
  };
}
