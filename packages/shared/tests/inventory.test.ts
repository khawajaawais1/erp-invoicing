import { describe, expect, it } from 'vitest';
import {
  formatQty,
  fromBaseQty,
  packPrice,
  toBaseQty,
  weightedAverageCost,
} from '../src/inventory';

describe('weightedAverageCost (parity with public.weighted_average_cost)', () => {
  // Same cases as backend/supabase/tests/080_stock_ledger.test.sql
  it.each([
    [1000, 300, 1000, 320, '310'],
    [0, 0, 50, '12.345678', '12.345678'],
    [3, 10, 7, 20, '17'],
    [-5, 10, 5, 12, '12'], // negative on hand: inflow cost wins
    ['1', '0.1', '2', '0.2', '0.166667'], // rounds to 6 dp half-up
  ])('(%s @ %s) + (%s @ %s) → %s', (q0, a0, q1, c1, expected) => {
    expect(weightedAverageCost(q0, a0, q1, c1).toString()).toBe(expected);
  });
});

describe('unit conversion', () => {
  it('converts packaging to base units and back', () => {
    expect(toBaseQty(3, 200).toString()).toBe('600');
    expect(toBaseQty('2.5', 25).toString()).toBe('62.5');
    expect(fromBaseQty(600, 200).toString()).toBe('3');
    expect(toBaseQty(1500, '0.001').toString()).toBe('1.5'); // 1500 g → 1.5 kg
  });

  it('derives packaging prices unless overridden', () => {
    expect(packPrice(350, 200).toString()).toBe('70000');
    expect(packPrice(350, 200, 68000).toString()).toBe('68000');
  });

  it('formats quantities without float noise', () => {
    expect(formatQty('1200.5', 'en-US', 'L')).toBe('1,200.5 L');
    expect(formatQty('0.1', 'en-US')).toBe('0.1');
  });
});

describe('suggestedUnitCost', () => {
  it('scales the purchase rate to the chosen unit', async () => {
    const { suggestedUnitCost } = await import('../src/inventory');
    expect(suggestedUnitCost(300, 1)).toBe('300');
    expect(suggestedUnitCost('300', 200)).toBe('60000');
    expect(suggestedUnitCost('12.345678', 1)).toBe('12.3457');
    expect(suggestedUnitCost(0, 200)).toBe('');
    expect(suggestedUnitCost(null, 1)).toBe('');
  });
});
