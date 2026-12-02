/**
 * Fiscal-year helpers. A fiscal year is labelled by the calendar year in which it ENDS
 * when it does not start in January (e.g. Jul-2025 … Jun-2026 → FY 2026), matching
 * Pakistan FBR convention. Must match `public.fiscal_year_of()` in SQL.
 */
export function fiscalYearOf(date: Date, startMonth: number): number {
  if (startMonth < 1 || startMonth > 12) throw new RangeError('startMonth must be 1..12');
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  if (startMonth === 1) return y;
  return m >= startMonth ? y + 1 : y;
}

/** Format a document number, e.g. ("INV", 2026, 123) → "INV-2026-000123". */
export function formatDocumentNumber(prefix: string, fiscalYear: number, seq: number): string {
  return `${prefix}-${String(fiscalYear)}-${String(seq).padStart(6, '0')}`;
}
