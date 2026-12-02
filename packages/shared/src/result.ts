import type { AppError } from './errors';

/**
 * Discriminated union returned by every Server Action and service function.
 * Never throw across the server/client boundary — return `err(...)` instead.
 */
export type Result<T, E = AppError> = { ok: true; data: T } | { ok: false; error: E };

/** Wrap a successful value. */
export function ok<T>(data: T): Result<T, never> {
  return { ok: true, data };
}

/** Wrap a failure. */
export function err<E = AppError>(error: E): Result<never, E> {
  return { ok: false, error };
}

/** Type guard for the success branch. */
export function isOk<T, E>(result: Result<T, E>): result is { ok: true; data: T } {
  return result.ok;
}
