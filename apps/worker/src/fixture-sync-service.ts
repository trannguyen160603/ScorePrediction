import { FixtureSyncRepository } from '@scoreprediction/db';
import type { FootballPage } from '@scoreprediction/domain';
import {
  FootballProviderError,
  ProviderRateLimitError,
  ProviderTimeoutError,
  type FootballDataProvider,
} from '@scoreprediction/football-provider';

export function retryDelay(attempt: number, retryAfterMs = 0): number {
  return Math.max(
    Math.min(300_000, 1000 * 2 ** Math.min(20, Math.max(0, attempt - 1))),
    retryAfterMs,
  );
}
export function isStale(
  lastUpdatedAt: string | null,
  now: Date,
  maxAgeMs = 900_000,
) {
  return !lastUpdatedAt || now.getTime() - Date.parse(lastUpdatedAt) > maxAgeMs;
}
export class FixtureSyncService {
  constructor(
    private readonly repository: FixtureSyncRepository,
    private readonly provider: FootballDataProvider,
    private readonly log: (message: string) => void,
    private readonly now: () => Date = () => new Date(),
    private readonly timeoutMs = 10_000,
  ) {}
  private async request<T>(call: (signal: AbortSignal) => Promise<T>) {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        call(controller.signal),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new ProviderTimeoutError(this.provider.id));
          }, this.timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  private async pages<T>(
    fetch: (
      cursor: string | undefined,
      signal: AbortSignal,
    ) => Promise<FootballPage<T>>,
    save: (items: readonly T[], stale: boolean) => Promise<void>,
  ) {
    let cursor: string | undefined;
    const seen = new Set<string>();
    do {
      const page = await this.request((signal) => fetch(cursor, signal));
      const stale = isStale(page.metadata.lastUpdatedAt, this.now());
      await save(page.items, stale);
      if (stale && page.items.length)
        this.log(
          JSON.stringify({
            event: 'sync.warning',
            code: 'STALE_DATA',
            provider: this.provider.id,
          }),
        );
      cursor = page.nextCursor ?? undefined;
      if (cursor && seen.has(cursor)) throw new Error('INVALID_CURSOR');
      if (cursor) seen.add(cursor);
    } while (cursor);
  }
  async runOne() {
    const job = await this.repository.claim(this.provider.id, this.now());
    if (!job) return false;
    this.log(
      JSON.stringify({
        event: 'sync.started',
        jobId: job.id,
        type: job.type,
        attempt: job.attempts,
      }),
    );
    try {
      if (job.type === 'competitions') {
        await this.pages(
          (cursor, signal) =>
            this.provider.listCompetitions(
              { ...(cursor ? { cursor } : {}) },
              { signal },
            ),
          (items) => this.repository.competitions(job.workspaceId, items),
        );
      } else {
        for (const league of await this.repository.followed(
          job.workspaceId,
          this.provider.id,
        )) {
          if (!league.externalId) continue;
          const base = { competitionExternalId: league.externalId };
          if (job.type === 'fixtures') {
            await this.pages(
              (cursor, signal) =>
                this.provider.listSeasons(
                  { ...base, ...(cursor ? { cursor } : {}) },
                  { signal },
                ),
              async (seasons) => {
                for (const season of seasons)
                  await this.repository.season(
                    job.workspaceId,
                    league.id,
                    season.name,
                  );
              },
            );
            await this.pages(
              (cursor, signal) =>
                this.provider.listTeams(
                  { ...base, ...(cursor ? { cursor } : {}) },
                  { signal },
                ),
              async (teams) => {
                await this.repository.teams(job.workspaceId, teams);
                if (teams.length && this.provider.capabilities.getTeamLogos)
                  await this.pages(
                    (cursor, signal) =>
                      this.provider.getTeamLogos(
                        {
                          teamExternalIds: teams.map((x) => x.externalId),
                          ...(cursor ? { cursor } : {}),
                        },
                        { signal },
                      ),
                    (logos) => this.repository.logos(job.workspaceId, logos),
                  );
              },
            );
            await this.pages(
              (cursor, signal) =>
                this.provider.listFixtures(
                  { ...base, ...(cursor ? { cursor } : {}) },
                  { signal },
                ),
              async (items) => {
                for (const item of items)
                  await this.repository.fixture(
                    job.workspaceId,
                    league.id,
                    item,
                    isStale(item.providerLastUpdatedAt, this.now()),
                  );
              },
            );
          } else {
            await this.pages(
              (cursor, signal) =>
                this.provider[
                  job.type === 'liveScores' ? 'getLiveScores' : 'getFinalScores'
                ]({ ...base, ...(cursor ? { cursor } : {}) }, { signal }),
              async (items) => {
                for (const item of items)
                  await this.repository.score(
                    job.workspaceId,
                    item,
                    isStale(item.providerLastUpdatedAt, this.now()),
                  );
              },
            );
          }
        }
      }
      await this.repository.finish(job.id);
      this.log(
        JSON.stringify({
          event: 'sync.completed',
          jobId: job.id,
          type: job.type,
        }),
      );
    } catch (error) {
      const code =
        error instanceof FootballProviderError
          ? error.code
          : 'PROVIDER_FAILURE';
      const retryable =
        error instanceof FootballProviderError && error.retryable;
      const retryAt =
        retryable && job.attempts < job.maxAttempts
          ? new Date(
              this.now().getTime() +
                retryDelay(
                  job.attempts,
                  error instanceof ProviderRateLimitError
                    ? (error.retryAfterMs ?? 0)
                    : 0,
                ),
            )
          : null;
      await this.repository.fail(job, code, retryAt);
      this.log(
        JSON.stringify({
          event: 'sync.failed',
          jobId: job.id,
          code,
          retryAt: retryAt?.toISOString() ?? null,
        }),
      );
    }
    return true;
  }
}
