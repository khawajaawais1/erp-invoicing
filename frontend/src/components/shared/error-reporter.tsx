'use client';
import { useEffect } from 'react';
import { reportClientError } from '@/lib/client-errors';

/** Catches uncaught errors and unhandled promise rejections in the browser. */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (ev: ErrorEvent) => {
      reportClientError(ev.error ?? ev.message, { source: 'window.onerror' });
    };
    const onRejection = (ev: PromiseRejectionEvent) => {
      reportClientError(ev.reason, { source: 'unhandledrejection' });
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);
  return null;
}
