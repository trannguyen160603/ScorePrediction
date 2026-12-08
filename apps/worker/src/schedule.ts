import type { FixtureSyncRepository } from '@scoreprediction/db';

// Free football-data accounts allow 10 requests/minute. Stable metadata is not a live feed.
export async function scheduleFootballJobs(
  repository: FixtureSyncRepository,
  provider: string,
  now: number,
  keyConfigured = true,
) {
  if (provider !== 'football-data')
    return repository.schedule(provider, String(Math.floor(now / 60_000)));
  await repository.schedule(
    provider,
    'catalog:' + Math.floor(now / (6 * 3600_000)),
    ['competitions'],
  );
  if (!keyConfigured) return;
  await repository.schedule(
    provider,
    'fixtures:' + Math.floor(now / 1800_000),
    ['fixtures'],
  );
  await repository.schedule(provider, 'scores:' + Math.floor(now / 300_000), [
    'liveScores',
    'finalScores',
  ]);
}
