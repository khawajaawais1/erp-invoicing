import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import type { AppError } from '@erp/shared';

/** Push server-side field errors (from a Result) into react-hook-form. Returns true if any were set. */
export function applyServerErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  error: AppError,
): boolean {
  if (!error.fieldErrors) return false;
  let any = false;
  for (const [field, messages] of Object.entries(error.fieldErrors)) {
    const message = messages[0];
    if (!message) continue;
    setError(field as Path<T>, { type: 'server', message });
    any = true;
  }
  return any;
}
