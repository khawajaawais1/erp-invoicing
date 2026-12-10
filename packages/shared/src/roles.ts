/**
 * Organization roles. MUST stay in sync with the `public.org_role` enum and
 * `public.org_role_rank()` in backend/supabase/migrations/0001_extensions_enums.sql.
 *
 * Hierarchical roles (owner > admin > accountant > viewer) are compared by rank.
 * `sales` and `inventory` are *lateral* roles: they rank above viewer but are not
 * comparable to each other or to accountant — use {@link hasAnyRole} for them.
 * `operations` may do whatever `inventory` OR `sales` may (mirrors `has_org_role` in 0021).
 */
export const ORG_ROLES = [
  'owner',
  'admin',
  'accountant',
  'operations',
  'sales',
  'inventory',
  'viewer',
] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const ROLE_RANK: Readonly<Record<OrgRole, number>> = {
  owner: 100,
  admin: 80,
  accountant: 60,
  operations: 50,
  sales: 40,
  inventory: 40,
  viewer: 10,
};

export const ROLE_LABELS: Readonly<Record<OrgRole, string>> = {
  owner: 'Owner',
  admin: 'Admin',
  accountant: 'Accountant',
  operations: 'Operations',
  sales: 'Sales',
  inventory: 'Inventory',
  viewer: 'Viewer',
};

/** One line per role, shown when inviting or changing a member. */
export const ROLE_DESCRIPTIONS: Readonly<Record<OrgRole, string>> = {
  owner: 'Everything, including deleting the company.',
  admin: 'Everything except deleting the company or changing the owner.',
  accountant: 'Invoices, payments, tax rules, reports and month closing.',
  operations:
    'Products, stock, purchases, sales invoices, manufacturing and deliveries. No payments, tax rules, users or settings.',
  sales: 'Customers, quotations and sales invoices. Cannot see cost, profit or purchases.',
  inventory: 'Products, stock, purchases, manufacturing and deliveries.',
  viewer: 'Read-only. Cannot see cost, profit or purchases.',
};

/** True when `role` ranks at or above `min` in the hierarchy. */
export function hasMinRole(role: OrgRole | null | undefined, min: OrgRole): boolean {
  if (!role) return false;
  return ROLE_RANK[role] >= ROLE_RANK[min];
}

/** True when `role` is one of `allowed`. Owner and admin are always allowed. */
export function hasAnyRole(role: OrgRole | null | undefined, allowed: readonly OrgRole[]): boolean {
  if (!role) return false;
  if (role === 'owner' || role === 'admin' || allowed.includes(role)) return true;
  return role === 'operations' && (allowed.includes('inventory') || allowed.includes('sales'));
}

/**
 * Capability matrix used by the UI to hide/disable actions. The database enforces
 * the same rules through RLS; this map is a UX convenience, never the security boundary.
 */
export const CAPABILITIES = {
  'org.update': ['owner', 'admin'],
  'org.delete': ['owner'],
  'members.manage': ['owner', 'admin'],
  'settings.manage': ['owner', 'admin'],
  'tax.manage': ['owner', 'admin', 'accountant'],
  'products.write': ['owner', 'admin', 'operations', 'inventory'],
  'masterData.write': ['owner', 'admin', 'operations', 'inventory'],
  'hsCodes.write': ['owner', 'admin', 'accountant', 'operations', 'inventory'],
  'stock.adjust': ['owner', 'admin', 'operations', 'inventory'],
  'production.write': ['owner', 'admin', 'operations', 'inventory'],
  'stock.viewCost': ['owner', 'admin', 'accountant', 'operations', 'inventory'],
  'parties.write': ['owner', 'admin', 'accountant', 'operations', 'sales', 'inventory'],
  'sales.write': ['owner', 'admin', 'accountant', 'operations', 'sales'],
  'sales.post': ['owner', 'admin', 'accountant', 'operations', 'sales'],
  'purchases.view': ['owner', 'admin', 'accountant', 'operations', 'inventory'],
  'purchases.write': ['owner', 'admin', 'accountant', 'operations', 'inventory'],
  'payments.write': ['owner', 'admin', 'accountant'],
  'vehicles.write': ['owner', 'admin', 'operations', 'inventory'],
  'reports.view': ['owner', 'admin', 'accountant', 'operations', 'sales', 'inventory', 'viewer'],
  'periods.close': ['owner', 'admin', 'accountant'],
  'periods.reopen': ['owner', 'admin'],
} as const satisfies Record<string, readonly OrgRole[]>;

export type Capability = keyof typeof CAPABILITIES;

/** True when `role` grants `capability`. */
export function can(role: OrgRole | null | undefined, capability: Capability): boolean {
  if (!role) return false;
  return (CAPABILITIES[capability] as readonly OrgRole[]).includes(role);
}

/**
 * May a user with these memberships create a new organization? Owners can, and so can a
 * new sign-up with no organization; staff (admin and below) cannot.
 * Mirrors `public.can_create_organization()` (platform admins are also allowed there).
 */
export function canCreateOrganization(roles: readonly OrgRole[]): boolean {
  return roles.length === 0 || roles.includes('owner');
}

/** Only the owner may delete entries outright (posted documents included). */
export function canDeleteEntries(role: OrgRole | null | undefined): boolean {
  return role === 'owner';
}

/** Roles a member with `actor` role may assign to others (cannot grant above yourself). */
export function assignableRoles(actor: OrgRole): OrgRole[] {
  if (actor === 'owner') return [...ORG_ROLES];
  if (actor === 'admin') return ORG_ROLES.filter((r) => r !== 'owner');
  return [];
}
