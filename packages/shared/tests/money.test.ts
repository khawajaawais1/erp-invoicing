import { describe, expect, it } from 'vitest';
import { dec, formatMoney, roundMoney, sum, toDbNumeric } from '../src/money';

describe('money', () => {
  it('avoids float drift', () => {
    expect(sum(['0.1', '0.2']).toString()).toBe('0.3');
    expect(dec('1.005').times(1000).toString()).toBe('1005');
  });

  it.each([
    ['1.005', '1.01'],
    ['1.004', '1.00'],
    ['2.675', '2.68'], // float would give 2.67
    ['-1.005', '-1.01'], // half-up = away from zero
    ['0.125', '0.13'],
  ])('rounds %s half-up to %s', (input, expected) => {
    expect(roundMoney(input).toFixed(2)).toBe(expected);
  });

  it('serializes to fixed 4dp for numeric(18,4)', () => {
    expect(toDbNumeric('12.34567')).toBe('12.3457');
    expect(toDbNumeric(5)).toBe('5.0000');
  });

  it('rejects non-finite input', () => {
    expect(() => dec(Number.NaN)).toThrow(RangeError);
  });

  it('formats with Intl after decimal rounding', () => {
    expect(formatMoney('1234.565', { currency: 'USD', locale: 'en-US' })).toBe('$1,234.57');
    expect(formatMoney('1000', { currency: 'USD', locale: 'en-US', showCurrency: false })).toBe(
      '1,000.00',
    );
  });
});
