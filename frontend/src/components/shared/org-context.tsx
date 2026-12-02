'use client';
import * as React from 'react';
import { can, type Capability, type OrgRole } from '@erp/shared';
import { orgFormat, type OrgFormat } from '@/lib/format';

export interface ClientOrg {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  role: OrgRole;
  currencyCode: string;
  locale: string;
  timezone: string;
}

export interface ClientUser {
  id: string;
  email: string;
  fullName: string | null;
  isPlatformAdmin: boolean;
}

interface Ctx {
  org: ClientOrg;
  user: ClientUser;
  orgs: { id: string; name: string; slug: string; role: OrgRole }[];
}

const OrgContext = React.createContext<Ctx | null>(null);

export function OrgProvider({ value, children }: { value: Ctx; children: React.ReactNode }) {
  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

/** Active organization, current user and the user's other orgs. */
export function useOrg(): Ctx {
  const ctx = React.useContext(OrgContext);
  if (!ctx) throw new Error('useOrg must be used inside <OrgProvider>');
  return ctx;
}

/** UI permission check (RLS remains the real guard). */
export function useCan(capability: Capability): boolean {
  return can(useOrg().org.role, capability);
}

/** Money / quantity / date formatting in the active organization's locale and currency. */
export function useOrgFormat(): OrgFormat {
  const { org } = useOrg();
  return React.useMemo(() => orgFormat(org), [org]);
}
