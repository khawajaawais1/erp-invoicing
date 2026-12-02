import Decimal from 'decimal.js';

/**
 * Money & quantity arithmetic. NEVER use JS `number` arithmetic for money.
 *
 * Policy (mirrors the DB, see super.md → "Rounding policy"):
 *  - Storage: numeric(18,4) for money, numeric(18,6) for quantities.
 *  - Computation: full precision with decimal.js (precision 40).
 *  - Presentation & per-line totals: rounded HALF-UP to 2 decimals.
 */
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type DecimalValue = InstanceType<typeof D>;
export type DecimalInput = DecimalValue | string | number;

/** Number of decimals for presented / per-line rounded amounts. */
export const MONEY_DP = 2;
/** Number of decimals persisted for money columns. */
export const MONEY_STORAGE_DP = 4;
/** Number of decimals persisted for quantity columns. */
export const QTY_STORAGE_DP = 6;

/** Parse any accepted input into a Decimal. Throws on NaN/Infinity. */
export function dec(value: DecimalInput): DecimalValue {
  const d = new D(value);
  if (!d.isFinite()) throw new RangeError(`Invalid decimal: ${String(value)}`);
  return d;
}

/** Round half-up to `dp` decimals (default 2). */
export function roundMoney(value: DecimalInput, dp: number = MONEY_DP): DecimalValue {
  return dec(value).toDecimalPlaces(dp, Decimal.ROUND_HALF_UP);
}

/** Sum a list of decimals exactly. */
export function sum(values: readonly DecimalInput[]): DecimalValue {
  return values.reduce<DecimalValue>((acc, v) => acc.plus(dec(v)), new D(0));
}

/** Serialize for Postgres numeric columns (string avoids float conversion). */
export function toDbNumeric(value: DecimalInput, dp: number = MONEY_STORAGE_DP): string {
  return dec(value).toDecimalPlaces(dp, Decimal.ROUND_HALF_UP).toFixed(dp);
}

export interface MoneyFormatOptions {
  currency: string;
  locale?: string;
  /** Show the currency symbol/code. Default true. */
  showCurrency?: boolean;
}

/**
 * Format an amount for display using Intl. The value is rounded half-up with
 * decimal.js *before* being handed to Intl, so Intl never rounds a float.
 */
export function formatMoney(value: DecimalInput, opts: MoneyFormatOptions): string {
  const fixed = roundMoney(value).toFixed(MONEY_DP);
  const fmt = new Intl.NumberFormat(opts.locale ?? 'en-PK', {
    style: opts.showCurrency === false ? 'decimal' : 'currency',
    currency: opts.currency,
    minimumFractionDigits: MONEY_DP,
    maximumFractionDigits: MONEY_DP,
  });
  // Intl accepts numeric strings (ES2023 Intl.NumberFormat v3) — exact for 2dp strings.
  return fmt.format(fixed as `${number}`);
}
