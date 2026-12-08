export const INT64_MAX = 9223372036854775807n;
export type RoundingMode = 'halfUp' | 'down' | 'up';
export interface SettlementOdd {
  id: string;
  homeScore: number | null;
  awayScore: number | null;
  isOtherScore: boolean;
}
export interface SettlementBet {
  id: string;
  playerId: string;
  scoreOddId: string;
  coins: bigint;
  multiplierSnapshot: bigint;
  multiplierScale: number;
  payoutRoundingMode: RoundingMode;
  previousPayout: bigint;
}
export type SettlementResult =
  { mode: 'score'; homeScore: number; awayScore: number } | { mode: 'void' };
export class SettlementRuleError extends Error {
  constructor(readonly code: 'PAYOUT_OVERFLOW' | 'INVALID_REQUEST') {
    super(code);
  }
}
export function payout(
  coins: bigint,
  multiplier: bigint,
  scale = 100,
  rounding: RoundingMode = 'halfUp',
) {
  if (coins <= 0n || coins > INT64_MAX || multiplier <= 0n || scale !== 100)
    throw new SettlementRuleError('INVALID_REQUEST');
  const numerator = coins * multiplier,
    denominator = BigInt(scale);
  const remainder = numerator % denominator;
  const rounded =
    numerator / denominator +
    ((rounding === 'up' && remainder > 0n) ||
    (rounding === 'halfUp' && remainder * 2n >= denominator)
      ? 1n
      : 0n);
  if (rounded > INT64_MAX) throw new SettlementRuleError('PAYOUT_OVERFLOW');
  return { numerator, denominator, rounded };
}
export function calculateSettlement(
  odds: readonly SettlementOdd[],
  bets: readonly SettlementBet[],
  result: SettlementResult,
) {
  if (
    result.mode === 'score' &&
    ![result.homeScore, result.awayScore].every(
      (n) => Number.isInteger(n) && n >= 0 && n <= 2147483647,
    )
  )
    throw new SettlementRuleError('INVALID_REQUEST');
  const exact =
    result.mode === 'score' &&
    odds.some(
      (o) =>
        !o.isOtherScore &&
        o.homeScore === result.homeScore &&
        o.awayScore === result.awayScore,
    );
  const lines = bets.map((b) => {
    const odd = odds.find((o) => o.id === b.scoreOddId);
    if (!odd || b.coins <= 0n || b.coins > INT64_MAX)
      throw new SettlementRuleError('INVALID_REQUEST');
    const won =
      result.mode === 'score' &&
      (odd.isOtherScore
        ? !exact
        : odd.homeScore === result.homeScore &&
          odd.awayScore === result.awayScore);
    const amount =
      result.mode === 'void'
        ? { numerator: b.coins * 100n, denominator: 100n, rounded: b.coins }
        : won
          ? payout(
              b.coins,
              b.multiplierSnapshot,
              b.multiplierScale,
              b.payoutRoundingMode,
            )
          : { numerator: 0n, denominator: 100n, rounded: 0n };
    return {
      betId: b.id,
      playerId: b.playerId,
      coins: b.coins.toString(),
      status:
        result.mode === 'void'
          ? ('voided' as const)
          : won
            ? ('won' as const)
            : ('lost' as const),
      rawPayoutNumerator: amount.numerator.toString(),
      rawPayoutScale: Number(amount.denominator),
      payout: amount.rounded.toString(),
      previousPayout: b.previousPayout.toString(),
      delta: (amount.rounded - b.previousPayout).toString(),
    };
  });
  const totalCoins = bets.reduce((s, b) => s + b.coins, 0n),
    totalPayout = lines.reduce((s, b) => s + BigInt(b.payout), 0n),
    previousPayout = bets.reduce((s, b) => s + b.previousPayout, 0n);
  const players = [...new Set(bets.map((x) => x.playerId))].map((playerId) => {
    const entries = lines.filter((x) => x.playerId === playerId);
    return {
      playerId,
      coins: entries.reduce((s, x) => s + BigInt(x.coins), 0n).toString(),
      payout: entries.reduce((s, x) => s + BigInt(x.payout), 0n).toString(),
      previousPayout: entries
        .reduce((s, x) => s + BigInt(x.previousPayout), 0n)
        .toString(),
      delta: entries.reduce((s, x) => s + BigInt(x.delta), 0n).toString(),
    };
  });
  return {
    resultType:
      result.mode === 'void'
        ? ('cancelled' as const)
        : exact
          ? ('exactScore' as const)
          : ('otherScore' as const),
    lines,
    players,
    totalCoins: totalCoins.toString(),
    totalPayout: totalPayout.toString(),
    previousPayout: previousPayout.toString(),
    delta: (totalPayout - previousPayout).toString(),
    profit: (totalCoins - totalPayout).toString(),
  };
}
