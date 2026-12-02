/** Stable, machine-readable error codes shared by server and client. */
export const ERROR_CODES = [
  'VALIDATION',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'PLAN_LIMIT',
  'PERIOD_CLOSED',
  'INSUFFICIENT_STOCK',
  'INTERNAL',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Serializable error shape returned inside `Result`. */
export interface AppError {
  code: ErrorCode;
  /** Human-readable message, safe to show to end users. */
  message: string;
  /** Per-field validation messages, keyed by form field path. */
  fieldErrors?: Record<string, string[]>;
}

/** Construct an {@link AppError}. */
export function appError(
  code: ErrorCode,
  message: string,
  fieldErrors?: Record<string, string[]>,
): AppError {
  return fieldErrors ? { code, message, fieldErrors } : { code, message };
}

/**
 * Map a Postgres / PostgREST error (from supabase-js) to an AppError.
 * SQLSTATEs raised by our own functions use the custom `P0xxx` / standard codes below.
 */
export function fromPostgresError(
  e: { code?: string; message?: string } | null | undefined,
): AppError {
  const code = e?.code ?? '';
  switch (code) {
    case '23505':
      return appError('CONFLICT', 'A record with these details already exists.');
    case '23503':
      return appError('CONFLICT', 'This record is referenced by other data.');
    case '23514':
    case '22023':
      return appError('VALIDATION', e?.message ?? 'Invalid data.');
    case '42501':
      return appError('FORBIDDEN', 'You do not have permission to do that.');
    case 'PGRST116':
      return appError('NOT_FOUND', 'Record not found.');
    case 'P0002':
      return appError('NOT_FOUND', e?.message ?? 'Record not found.');
    case 'P0010':
      return appError('PERIOD_CLOSED', e?.message ?? 'The accounting period is closed.');
    case 'P0011':
      return appError('PLAN_LIMIT', e?.message ?? 'Your plan limit has been reached.');
    case 'P0013':
      return appError('INSUFFICIENT_STOCK', e?.message ?? 'Not enough stock.');
    default:
      return appError('INTERNAL', 'Something went wrong. Please try again.');
  }
}
