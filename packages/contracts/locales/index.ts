import en from './en.json' with { type: 'json' };
import vi from './vi.json' with { type: 'json' };
import type { TranslationKey } from './keys.generated.js';
export * from './keys.generated.js';

export type SupportedLocale = 'en' | 'vi';
export const catalogs = { en, vi } satisfies Record<
  SupportedLocale,
  Record<TranslationKey, string>
>;
export const roleTranslationKeys = {
  owner: 'role.owner',
  admin: 'role.admin',
  viewer: 'role.viewer',
} as const satisfies Record<'owner' | 'admin' | 'viewer', TranslationKey>;
export const statusTranslationKeys = {
  match: {
    upcoming: 'status.match.upcoming',
    live: 'status.match.live',
    finished: 'status.match.finished',
    postponed: 'status.match.postponed',
    cancelled: 'status.match.cancelled',
  },
  betting: {
    open: 'status.betting.open',
    locked: 'status.betting.locked',
    suspended: 'status.betting.suspended',
    settled: 'status.betting.settled',
  },
  bet: {
    pending: 'status.bet.pending',
    won: 'status.bet.won',
    lost: 'status.bet.lost',
    voided: 'status.bet.voided',
  },
  sync: { error: 'status.sync.error', conflict: 'status.sync.conflict' },
} as const satisfies Record<string, Record<string, TranslationKey>>;
