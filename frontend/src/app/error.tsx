'use client';
import { reportClientError } from '@/lib/client-errors';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError(error, {
      source: 'error-boundary',
      ...(error.digest && { digest: error.digest }),
    });
  }, [error]);
  return (
    <div
      role="alert"
      className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center"
    >
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        An unexpected error occurred.{error.digest ? ` Reference: ${error.digest}` : ''}
      </p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
