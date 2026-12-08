import { describe, expect, it, vi } from 'vitest';
import { FixtureSyncRepository } from '@scoreprediction/db';
import {
  MockFootballDataProvider,
  ProviderRateLimitError,
} from '@scoreprediction/football-provider';
import {
  FixtureSyncService,
  isStale,
  retryDelay,
} from '../src/fixture-sync-service.js';

describe('football sync retries and stale metadata', () => {
  it('uses exponential backoff and honors Retry-After even beyond the normal cap', () => {
    expect([1, 2, 3, 20].map((x) => retryDelay(x))).toEqual([
      1000, 2000, 4000, 300000,
    ]);
    expect(retryDelay(2, 600000)).toBe(600000);
    expect(isStale(null, new Date())).toBe(true);
    expect(
      isStale('2026-12-07T00:00:00Z', new Date('2026-12-07T00:16:00Z')),
    ).toBe(true);
    expect(
      isStale('2026-12-07T00:00:00Z', new Date('2026-12-07T00:01:00Z')),
    ).toBe(false);
  });
  it('persists a rate-limit retry without dropping existing records', async () => {
    const claim = vi.fn().mockResolvedValue({
      id: 'job',
      workspaceId: 'w',
      type: 'competitions',
      provider: 'mock',
      attempts: 2,
      maxAttempts: 5,
    });
    const fail = vi.fn();
    const competitions = vi.fn();
    const repository = {
      claim,
      fail,
      competitions,
    } as unknown as FixtureSyncRepository;
    const provider = new MockFootballDataProvider({
      failures: {
        listCompetitions: () => new ProviderRateLimitError('mock', 30_000),
      },
    });
    const now = () => new Date('2026-12-07T01:00:00Z');
    await new FixtureSyncService(repository, provider, vi.fn(), now).runOne();
    expect(fail).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'job' }),
      'RATE_LIMITED',
      new Date('2026-12-07T01:00:30Z'),
    );
    expect(competitions).not.toHaveBeenCalled();
  });
  it('marks a timeout and exhausts the job instead of hanging on an uncooperative provider', async () => {
    const fail = vi.fn();
    const repository = {
      claim: vi.fn().mockResolvedValue({
        id: 'job',
        workspaceId: 'w',
        type: 'competitions',
        provider: 'mock',
        attempts: 5,
        maxAttempts: 5,
      }),
      fail,
    } as unknown as FixtureSyncRepository;
    const provider = new MockFootballDataProvider();
    vi.spyOn(provider, 'listCompetitions').mockImplementation(
      () => new Promise(() => {}),
    );
    await new FixtureSyncService(
      repository,
      provider,
      vi.fn(),
      () => new Date(),
      5,
    ).runOne();
    expect(fail).toHaveBeenCalledWith(expect.anything(), 'TIMEOUT', null);
  });
  it('logs stale data while retaining the normalized source records', async () => {
    const competitions = vi.fn();
    const finish = vi.fn();
    const log = vi.fn();
    const repository = {
      claim: vi.fn().mockResolvedValue({
        id: 'job',
        workspaceId: 'w',
        type: 'competitions',
      }),
      competitions,
      finish,
    } as unknown as FixtureSyncRepository;
    await new FixtureSyncService(
      repository,
      new MockFootballDataProvider(),
      log,
      () => new Date('2026-12-08T00:00:00Z'),
    ).runOne();
    expect(competitions).toHaveBeenCalled();
    expect(
      log.mock.calls.some(
        ([value]) => JSON.parse(value as string).code === 'STALE_DATA',
      ),
    ).toBe(true);
    expect(finish).toHaveBeenCalledWith('job');
  });
});
