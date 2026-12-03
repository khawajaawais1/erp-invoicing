'use client';
import { reportClientError } from '@/lib/client-errors';
import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Error boundary for all org pages — keeps the shell (sidebar/top bar) usable. */
export default function OrgError({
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
      className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-16 text-center"
    >
      <AlertTriangle className="size-6 text-destructive" aria-hidden />
      <h2 className="font-semibold">This page failed to load</h2>
      <p className="text-sm text-muted-foreground">
        {error.digest ? `Reference: ${error.digest}` : 'Please try again.'}
      </p>
      <Button variant="outline" onClick={reset}>
        Retry
      </Button>
    </div>
  );
}
