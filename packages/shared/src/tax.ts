import { dec, D, type DecimalInput, type DecimalValue } from './money';
import type { TaxKind, TaxTreatment } from './constants';

/**
 * Line tax calculator. MUST produce exactly the same result as
 * `public.compute_tax_line(jsonb)` (backend/supabase/migrations/…_tax_engine.sql).
 * Parity is proven by packages/shared/tests/fixtures/tax-cases.json, which both
 * Vitest (tests/tax.test.ts) and pgTAP (generated 110_tax_parity.test.sql) run.
 *
 * Rules:
 *  - target    = round2(qty × rate − discount)            (rate per selling unit)
 *  - exclusive : value = target
 *  - inclusive : value = round2((target − Σ fixed added) ÷ (1 + Σ% added / 100));
 *                after computing taxes, the rounding residual is moved into value so
 *                value + added taxes = target exactly.
 *  - % tax     = round2(value × rate / 100)
 *  - per-unit  = round2(qtyBase × ruleQtyFactor × amountPerUnit)
 *  - withheld taxes are computed (on the taxable value) but not added to the line total.
 *  - a tax with `inBase` (e.g. FED) is added to the taxable value of every LATER tax in the
 *    list (taxes come ordered by sort order): ST = round2((value + FED) × 18%).
 *    Inclusive prices solve value from target = A × value + B for the compounded chain.
 *  - a % tax with `onGross` is charged on value + ALL taxes before it (e.g. 0.5% advance
 *    income tax on the value including sales tax); it changes no other tax's base.
 *  - every rounding is HALF-UP (away from zero) to 2 dp.
 */
export interface TaxSpec {
  code: string;
  name: string;
  kind: TaxKind;
  treatment: TaxTreatment;
  rate?: DecimalInput | null;
  amountPerUnit?: DecimalInput | null;
  /** Converts BASE units into the per-unit tax's unit (1 when the same unit). */
  ruleQtyFactor?: DecimalInput | null;
  isExempt?: boolean;
  /** Later taxes are charged on value + this tax (tax on tax, e.g. sales tax on value incl. FED). */
  inBase?: boolean;
  /** This % tax is charged on value + every tax before it (e.g. WHT 0.5% of value incl. sales tax). */
  onGross?: boolean;
}

export interface TaxLineInput {
  /** Quantity in the selling unit (negative for returns). */
  qty: DecimalInput;
  /** Base units per selling unit (drum → 200). */
  factor?: DecimalInput;
  /** Price per selling unit. */
  rate: DecimalInput;
  /** Discount amount for the whole line. */
  discount?: DecimalInput;
  /** Prices include the added taxes. */
  inclusive?: boolean;
  taxes: readonly TaxSpec[];
}

export interface TaxLineTax {
  code: string;
  name: string;
  kind: TaxKind;
  treatment: TaxTreatment;
  rate: string | null;
  amountPerUnit: string | null;
  base: string;
  amount: string;
  isExempt: boolean;
}

export interface TaxLineResult {
  qtyBase: string;
  value: string;
  taxes: TaxLineTax[];
  totalAdded: string;
  totalWithheld: string;
  lineTotal: string;
}

const r2 = (v: DecimalValue) => v.toDecimalPlaces(2, D.ROUND_HALF_UP);
const r6 = (v: DecimalValue) => v.toDecimalPlaces(6, D.ROUND_HALF_UP);
const opt = (v: DecimalInput | null | undefined) =>
  v === null || v === undefined || v === '' ? null : dec(v);

/** Compute one invoice line's value and taxes. Amounts are returned as fixed-2dp strings. */
export function computeTaxLine(input: TaxLineInput): TaxLineResult {
  const qty = dec(input.qty);
  const factor = opt(input.factor) ?? dec(1);
  const qtyBase = r6(qty.times(factor));
  const target = r2(qty.times(input.rate).minus(opt(input.discount) ?? 0));
  const inclusive = input.inclusive ?? false;
  const perUnitBase = (t: TaxSpec) => r6(qtyBase.times(opt(t.ruleQtyFactor) ?? 1));

  let value = target;
  if (inclusive) {
    // target = A × value + B, built along the chain (later % taxes see earlier in-base taxes).
    let a = dec(1);
    let b = dec(0);
    let ca = dec(1); // taxable base = ca × value + cb
    let cb = dec(0);
    let ga = dec(1); // value + all taxes so far = ga × value + gb
    let gb = dec(0);
    for (const t of input.taxes) {
      if (t.isExempt || t.treatment === 'withheld') continue;
      if (t.kind === 'per_unit') {
        const k = r2(qtyBase.times(opt(t.ruleQtyFactor) ?? 1).times(opt(t.amountPerUnit) ?? 0));
        b = b.plus(k);
        gb = gb.plus(k);
        if (t.inBase) cb = cb.plus(k);
      } else {
        const r = (opt(t.rate) ?? dec(0)).div(100);
        const da = (t.onGross ? ga : ca).times(r);
        const db = (t.onGross ? gb : cb).times(r);
        a = a.plus(da);
        b = b.plus(db);
        ga = ga.plus(da);
        gb = gb.plus(db);
        if (t.inBase) {
          ca = ca.plus(da);
          cb = cb.plus(db);
        }
      }
    }
    value = r2(target.minus(b).div(a));
  }

  let added = dec(0);
  let withheld = dec(0);
  let extra = dec(0); // in-base taxes so far
  let gross = dec(0); // all added taxes so far
  const taxes = input.taxes.map((t) => {
    let base: DecimalValue;
    let amount: DecimalValue;
    const before = t.onGross ? gross : extra;
    if (t.isExempt) {
      amount = dec(0);
      base = t.kind === 'per_unit' ? dec(0) : value.plus(before);
    } else if (t.kind === 'per_unit') {
      base = perUnitBase(t);
      amount = r2(base.times(opt(t.amountPerUnit) ?? 0));
    } else {
      base = value.plus(before);
      amount = r2(base.times(opt(t.rate) ?? 0).div(100));
    }
    if (t.treatment === 'withheld') withheld = withheld.plus(amount);
    else {
      added = added.plus(amount);
      if (!t.isExempt) {
        gross = gross.plus(amount);
        if (t.inBase) extra = extra.plus(amount);
      }
    }
    return { t, base, amount, before };
  });

  if (inclusive) {
    const residual = target.minus(value.plus(added));
    if (!residual.isZero()) {
      value = value.plus(residual);
      for (const x of taxes) if (x.t.kind === 'percentage') x.base = value.plus(x.before);
    }
  }

  return {
    qtyBase: qtyBase.toString(),
    value: value.toFixed(2),
    taxes: taxes.map(({ t, base, amount }) => ({
      code: t.code,
      name: t.name,
      kind: t.kind,
      treatment: t.treatment,
      rate: opt(t.rate)?.toString() ?? null,
      amountPerUnit: opt(t.amountPerUnit)?.toString() ?? null,
      base: t.kind === 'per_unit' ? base.toString() : base.toFixed(2),
      amount: amount.toFixed(2),
      isExempt: t.isExempt ?? false,
    })),
    totalAdded: added.toFixed(2),
    totalWithheld: withheld.toFixed(2),
    lineTotal: value.plus(added).toFixed(2),
  };
}

/** Sum line results into document totals (sums of rounded line amounts). */
export function sumTaxLines(lines: readonly TaxLineResult[]) {
  const byCode = new Map<
    string,
    { code: string; name: string; amount: DecimalValue; base: DecimalValue }
  >();
  let value = dec(0);
  let added = dec(0);
  let withheld = dec(0);
  for (const l of lines) {
    value = value.plus(l.value);
    added = added.plus(l.totalAdded);
    withheld = withheld.plus(l.totalWithheld);
    for (const t of l.taxes) {
      const cur = byCode.get(t.code) ?? {
        code: t.code,
        name: t.name,
        amount: dec(0),
        base: dec(0),
      };
      cur.amount = cur.amount.plus(t.amount);
      if (t.kind === 'percentage' && !t.isExempt) cur.base = cur.base.plus(t.base);
      byCode.set(t.code, cur);
    }
  }
  return {
    value: value.toFixed(2),
    totalAdded: added.toFixed(2),
    totalWithheld: withheld.toFixed(2),
    grandTotal: value.plus(added).toFixed(2),
    byTax: [...byCode.values()].map((t) => ({
      code: t.code,
      name: t.name,
      base: t.base.toFixed(2),
      amount: t.amount.toFixed(2),
    })),
  };
}
