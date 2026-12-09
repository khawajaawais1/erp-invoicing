import { describe, expect, it } from 'vitest';
import { MAX_STICKERS, stickersFor } from '../src';

const line = (qty: string, total: string) => ({
  name: 'Acetone',
  sku: 'ACE',
  unit: 'L',
  qty,
  total,
});

describe('stickersFor', () => {
  it('prints one sticker per line with the tax-inclusive unit price', () => {
    const s = stickersFor([line('3', '354.00'), line('1', '99.99')], false);
    expect(s.map((x) => x.price)).toEqual(['118.00', '99.99']);
  });

  it('prints one per unit when asked, rounding part units up', () => {
    expect(stickersFor([line('2.5', '300')], true)).toHaveLength(3);
    expect(stickersFor([line('2.5', '300')], true)[0]?.price).toBe('120.00');
  });

  it('skips returns and never exceeds the cap', () => {
    expect(stickersFor([line('-1', '-10')], true)).toHaveLength(0);
    expect(stickersFor([line('100000', '100000')], true)).toHaveLength(MAX_STICKERS);
  });
});
