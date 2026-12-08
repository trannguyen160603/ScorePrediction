import { describe, expect, it } from 'vitest';
import {
  calculateSettlement,
  payout,
  INT64_MAX,
  type SettlementBet,
} from '../src/settlement.js';
const odds = [
  { id: 'exact', homeScore: 1, awayScore: 0, isOtherScore: false },
  { id: 'other', homeScore: null, awayScore: null, isOtherScore: true },
];
const bet = (extra: Partial<SettlementBet> = {}): SettlementBet => ({
  id: 'b',
  playerId: 'p',
  scoreOddId: 'exact',
  coins: 100n,
  multiplierSnapshot: 730n,
  multiplierScale: 100,
  payoutRoundingMode: 'halfUp',
  previousPayout: 0n,
  ...extra,
});
describe('integer settlement', () => {
  it('calculates 100×7.3=730 and 99×7.3=723 half-up', () => {
    expect(payout(100n, 730n).rounded).toBe(730n);
    expect(payout(99n, 730n)).toEqual({
      numerator: 72270n,
      denominator: 100n,
      rounded: 723n,
    });
  });
  it('supports down/up and exact half boundaries without floating point', () => {
    expect(payout(99n, 730n, 100, 'down').rounded).toBe(722n);
    expect(payout(99n, 730n, 100, 'up').rounded).toBe(723n);
    expect(payout(1n, 150n).rounded).toBe(2n);
    expect(payout(1n, 149n).rounded).toBe(1n);
  });
  it('preserves independent player entries and applies exact/other exclusively', () => {
    const b = [bet(), bet({ id: 'c', scoreOddId: 'other', coins: 20n })];
    const exact = calculateSettlement(odds, b, {
      mode: 'score',
      homeScore: 1,
      awayScore: 0,
    });
    expect(exact.lines.map((l) => l.status)).toEqual(['won', 'lost']);
    expect(exact.totalPayout).toBe('730');
    expect(exact.profit).toBe('-610');
    const other = calculateSettlement(odds, b, {
      mode: 'score',
      homeScore: 3,
      awayScore: 2,
    });
    expect(other.lines.map((l) => l.status)).toEqual(['lost', 'won']);
    expect(other.resultType).toBe('otherScore');
  });
  it('voids and refunds instead of recording losses', () => {
    const p = calculateSettlement(odds, [bet()], { mode: 'void' });
    expect(p.lines[0]).toMatchObject({ status: 'voided', payout: '100' });
    expect(p.profit).toBe('0');
  });
  it('computes correction deltas from original coins/snapshots', () => {
    const p = calculateSettlement(odds, [bet({ previousPayout: 730n })], {
      mode: 'score',
      homeScore: 0,
      awayScore: 0,
    });
    expect(p.delta).toBe('-730');
    expect(p.lines[0]?.previousPayout).toBe('730');
  });
  it('detects overflow and rejects zero/negative coins or invalid scale', () => {
    expect(() => payout(INT64_MAX, 200n)).toThrow('PAYOUT_OVERFLOW');
    for (const n of [0n, -1n])
      expect(() => payout(n, 100n)).toThrow('INVALID_REQUEST');
    expect(() => payout(1n, 100n, 1000)).toThrow();
  });
});
