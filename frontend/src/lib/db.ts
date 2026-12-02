/**
 * Money and quantities are sent to PostgREST as exact decimal STRINGS (from Zod
 * `decimalString`), never JS numbers, so no float rounding happens on the way in.
 * Generated types declare `numeric` columns as `number`; this helper marks rows
 * that intentionally carry decimal strings.
 */
export function decimalRow(row: Record<string, unknown>): never {
  return row as never;
}
