export function localDate(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const p = (type: string) => parts.find((x) => x.type === type)!.value;
  return `${p('year')}-${p('month')}-${p('day')}`;
}
export function addCalendarDays(date: string, n: number) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function startOfLocalDay(day: string, zone: string): Date {
  const target = Date.parse(day + 'T00:00:00Z');
  if (!Number.isFinite(target)) throw new Error('INVALID_DATE');
  let low = target - 36 * 3600_000,
    high = target + 36 * 3600_000;
  // Comparing calendar dates stays monotonic across DST repeats/skips; no fixed 24-hour assumption.
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (localDate(new Date(mid), zone) < day) low = mid + 1;
    else high = mid;
  }
  if (localDate(new Date(low), zone) !== day) throw new Error('INVALID_DATE');
  return new Date(low);
}
export function periodRange(
  period: 'day' | 'week' | 'month' | 'all',
  date: string,
  zone: string,
) {
  if (period === 'all') return { from: null, to: null };
  let first = date,
    last = addCalendarDays(date, 1);
  if (period === 'week') {
    const d = new Date(date + 'T12:00:00Z');
    first = addCalendarDays(date, -((d.getUTCDay() + 6) % 7));
    last = addCalendarDays(first, 7);
  }
  if (period === 'month') {
    first = date.slice(0, 7) + '-01';
    const d = new Date(first + 'T12:00:00Z');
    d.setUTCMonth(d.getUTCMonth() + 1);
    last = d.toISOString().slice(0, 10);
  }
  return {
    from: startOfLocalDay(first, zone),
    to: startOfLocalDay(last, zone),
  };
}
export interface StatisticBet {
  id: string;
  matchId: string;
  playerId: string;
  playerName: string;
  scoreLabelSnapshot: string;
  coins: bigint;
  settledPayout: bigint | null;
  status: 'pending' | 'won' | 'lost' | 'voided';
}
export function statistics(
  matchCount: number,
  bets: readonly StatisticBet[],
  minimumMatches = 1,
  metric: 'wins' | 'payout' | 'rate' = 'wins',
) {
  const decided = bets.filter((b) => b.status === 'won' || b.status === 'lost');
  const won = decided.filter((b) => b.status === 'won').length;
  const coins = bets.reduce((s, b) => s + b.coins, 0n),
    settledCoins = bets
      .filter((b) => b.status !== 'pending')
      .reduce((s, b) => s + b.coins, 0n),
    totalPayout = bets
      .filter((b) => b.status !== 'pending')
      .reduce((s, b) => s + (b.settledPayout ?? 0n), 0n);
  const topScores = [...new Set(bets.map((b) => b.scoreLabelSnapshot))]
    .map((label) => ({
      label,
      entries: bets.filter((b) => b.scoreLabelSnapshot === label).length,
      coins: bets
        .filter((b) => b.scoreLabelSnapshot === label)
        .reduce((s, b) => s + b.coins, 0n)
        .toString(),
    }))
    .sort((a, b) => b.entries - a.entries || a.label.localeCompare(b.label))
    .slice(0, 10);
  const leaderboard = [...new Set(bets.map((b) => b.playerId))]
    .map((playerId) => {
      const all = bets.filter((b) => b.playerId === playerId),
        eligible = all.filter((b) => b.status === 'won' || b.status === 'lost');
      const matches = new Set(eligible.map((b) => b.matchId)),
        wins = new Set(
          eligible.filter((b) => b.status === 'won').map((b) => b.matchId),
        );
      return {
        playerId,
        name: all[0]!.playerName,
        wonMatches: wins.size,
        totalMatches: matches.size,
        payout: eligible
          .filter((b) => b.status === 'won')
          .reduce((s, b) => s + (b.settledPayout ?? 0n), 0n)
          .toString(),
        winRate: matches.size ? wins.size / matches.size : 0,
      };
    })
    .filter((p) => p.totalMatches >= minimumMatches)
    .sort((a, b) => {
      if (metric === 'rate' && a.winRate !== b.winRate)
        return b.winRate - a.winRate;
      if (metric === 'payout' && a.payout !== b.payout)
        return BigInt(a.payout) > BigInt(b.payout) ? -1 : 1;
      return (
        b.wonMatches - a.wonMatches ||
        a.name.localeCompare(b.name) ||
        a.playerId.localeCompare(b.playerId)
      );
    });
  return {
    matchCount,
    betCount: bets.length,
    playerCount: new Set(bets.map((b) => b.playerId)).size,
    totalCoins: coins.toString(),
    settledCoins: settledCoins.toString(),
    pendingCoins: (coins - settledCoins).toString(),
    totalPayout: totalPayout.toString(),
    profit: (coins - totalPayout).toString(),
    settledProfit: (settledCoins - totalPayout).toString(),
    won,
    lost: decided.length - won,
    voided: bets.filter((b) => b.status === 'voided').length,
    decidedEntries: decided.length,
    winRate: decided.length ? won / decided.length : 0,
    topScores,
    leaderboard,
    bigWins: bets
      .filter((b) => b.status === 'won')
      .sort((a, b) =>
        (a.settledPayout ?? 0n) === (b.settledPayout ?? 0n)
          ? a.id.localeCompare(b.id)
          : (a.settledPayout ?? 0n) > (b.settledPayout ?? 0n)
            ? -1
            : 1,
      )
      .slice(0, 10)
      .map((b) => ({
        betId: b.id,
        playerName: b.playerName,
        scoreLabel: b.scoreLabelSnapshot,
        payout: b.settledPayout!.toString(),
      })),
  };
}
