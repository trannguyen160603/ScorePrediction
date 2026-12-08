import { expect, it } from 'vitest';
import {
  periodRange,
  statistics,
  type StatisticBet,
} from '../src/statistics.js';
it('uses workspace dates and DST calendar boundaries', () => {
  const day = periodRange('day', '2026-12-07', 'Asia/Ho_Chi_Minh');
  expect(day.from?.toISOString()).toBe('2026-12-06T17:00:00.000Z');
  expect(day.to?.toISOString()).toBe('2026-12-07T17:00:00.000Z');
  const dst = periodRange('day', '2026-03-08', 'America/New_York');
  expect(dst.to!.getTime() - dst.from!.getTime()).toBe(23 * 3600_000);
  const fall = periodRange('day', '2026-11-01', 'America/New_York');
  expect(fall.to!.getTime() - fall.from!.getTime()).toBe(25 * 3600_000);
  expect(periodRange('week', '2026-12-07', 'UTC').to?.toISOString()).toBe(
    '2026-12-14T00:00:00.000Z',
  );
});
it('defines win rate denominators, minimum matches and settled-only profit', () => {
  const base = {
    playerId: 'p',
    playerName: 'Player',
    scoreLabelSnapshot: '1-0',
    coins: 100n,
  };
  const bets: StatisticBet[] = [
    { ...base, id: 'a', matchId: 'm1', status: 'won', settledPayout: 730n },
    { ...base, id: 'b', matchId: 'm1', status: 'lost', settledPayout: 0n },
    { ...base, id: 'c', matchId: 'm2', status: 'lost', settledPayout: 0n },
    { ...base, id: 'd', matchId: 'm3', status: 'voided', settledPayout: 100n },
    { ...base, id: 'e', matchId: 'm4', status: 'pending', settledPayout: null },
  ];
  const s = statistics(4, bets);
  expect(s.leaderboard[0]).toMatchObject({
    wonMatches: 1,
    totalMatches: 2,
    winRate: 0.5,
    payout: '730',
  });
  expect(s.decidedEntries).toBe(3);
  expect(s.pendingCoins).toBe('100');
  expect(s.profit).toBe('-330');
  expect(s.settledProfit).toBe('-430');
  expect(statistics(4, bets, 3).leaderboard).toHaveLength(0);
  expect(statistics(0, [])).toMatchObject({
    winRate: 0,
    totalPayout: '0',
    profit: '0',
    leaderboard: [],
  });
});
