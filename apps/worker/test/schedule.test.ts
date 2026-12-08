import { expect, it, vi } from 'vitest';
import type { FixtureSyncRepository } from '@scoreprediction/db';
import { scheduleFootballJobs } from '../src/schedule.js';
it('uses slower buckets for a free real provider and only catalogs without credentials', async () => {
  const schedule = vi.fn();
  const repository = { schedule } as unknown as FixtureSyncRepository;
  await scheduleFootballJobs(repository, 'football-data', 1_800_000, true);
  expect(schedule.mock.calls).toEqual([
    ['football-data', 'catalog:0', ['competitions']],
    ['football-data', 'fixtures:1', ['fixtures']],
    ['football-data', 'scores:6', ['liveScores', 'finalScores']],
  ]);
  schedule.mockClear();
  await scheduleFootballJobs(repository, 'football-data', 0, false);
  expect(schedule.mock.calls).toEqual([
    ['football-data', 'catalog:0', ['competitions']],
  ]);
});
