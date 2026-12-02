'use client';
import type * as React from 'react';
import type { Capability } from '@erp/shared';
import { useCan } from './org-context';

/** Render children only when the current role has `capability`; otherwise `fallback`. */
export function Can({
  capability,
  children,
  fallback = null,
}: {
  capability: Capability;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  return useCan(capability) ? children : fallback;
}
