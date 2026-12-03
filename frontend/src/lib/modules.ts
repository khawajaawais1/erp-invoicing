import type { Capability } from '@erp/shared';

/**
 * Single source of truth for navigation, breadcrumbs and the command palette.
 * `phase` marks when a module ships; unreleased modules render a "coming soon" page.
 */
export type ModuleIcon =
  | 'dashboard'
  | 'products'
  | 'inventory'
  | 'customers'
  | 'suppliers'
  | 'sales'
  | 'quotations'
  | 'purchases'
  | 'payments'
  | 'vehicles'
  | 'trips'
  | 'tax'
  | 'reports'
  | 'periods'
  | 'activity'
  | 'settings'
  | 'members'
  | 'masterData'
  | 'movements'
  | 'manufacturing'
  | 'recipes';

export interface ModuleDef {
  key: string;
  /** Path below /[orgSlug]; '' is the dashboard. */
  path: string;
  label: string;
  icon: ModuleIcon;
  phase: number;
  capability?: Capability;
  keywords?: string[];
}

export interface ModuleGroup {
  label: string;
  items: ModuleDef[];
}

export const CURRENT_PHASE = 9;

export const MODULE_GROUPS: ModuleGroup[] = [
  {
    label: 'Overview',
    items: [
      {
        key: 'dashboard',
        path: '',
        label: 'Dashboard',
        icon: 'dashboard',
        phase: 1,
        keywords: ['home', 'kpi'],
      },
    ],
  },
  {
    label: 'Inventory',
    items: [
      {
        key: 'products',
        path: 'products',
        label: 'Products',
        icon: 'products',
        phase: 2,
        keywords: ['items', 'sku', 'hs code'],
      },
      {
        key: 'inventory',
        path: 'inventory',
        label: 'Stock',
        icon: 'inventory',
        phase: 2,
        keywords: ['warehouse', 'stock', 'adjust', 'transfer'],
      },
      {
        key: 'movements',
        path: 'inventory/movements',
        label: 'Stock ledger',
        icon: 'movements',
        phase: 2,
        keywords: ['movements', 'history'],
      },
      {
        key: 'master-data',
        path: 'master-data',
        label: 'Master data',
        icon: 'masterData',
        phase: 2,
        keywords: ['categories', 'brands', 'hs codes', 'units', 'warehouses'],
      },
    ],
  },
  {
    label: 'Parties',
    items: [
      {
        key: 'customers',
        path: 'customers',
        label: 'Customers',
        icon: 'customers',
        phase: 2,
        keywords: ['clients', 'buyers'],
      },
      {
        key: 'suppliers',
        path: 'suppliers',
        label: 'Suppliers',
        icon: 'suppliers',
        phase: 2,
        keywords: ['vendors'],
      },
    ],
  },
  {
    label: 'Transactions',
    items: [
      {
        key: 'sales',
        path: 'sales',
        label: 'Sales invoices',
        icon: 'sales',
        phase: 4,
        keywords: ['invoice', 'credit note'],
      },
      { key: 'quotations', path: 'quotations', label: 'Quotations', icon: 'quotations', phase: 4 },
      {
        key: 'purchases',
        path: 'purchases',
        label: 'Purchases',
        icon: 'purchases',
        phase: 4,
        keywords: ['debit note'],
        capability: 'purchases.view',
      },
      {
        key: 'payments',
        path: 'payments',
        label: 'Payments',
        icon: 'payments',
        phase: 4,
        keywords: ['receipts', 'aging'],
      },
    ],
  },
  {
    label: 'Manufacturing',
    items: [
      {
        key: 'manufacturing',
        path: 'manufacturing',
        label: 'Production',
        icon: 'manufacturing',
        phase: 9,
        keywords: ['manufacture', 'produce', 'batch', 'assemble', 'make'],
      },
      {
        key: 'recipes',
        path: 'manufacturing/recipes',
        label: 'Recipes',
        icon: 'recipes',
        phase: 9,
        keywords: ['bill of materials', 'bom', 'formula', 'ingredients'],
      },
    ],
  },
  {
    label: 'Logistics',
    items: [
      {
        key: 'trips',
        path: 'logistics/trips',
        label: 'Delivery trips',
        icon: 'trips',
        phase: 5,
        keywords: ['delivery', 'dispatch', 'tanker', 'route', 'gate pass', 'trip sheet'],
      },
      {
        key: 'vehicles',
        path: 'logistics/vehicles',
        label: 'Vehicles',
        icon: 'vehicles',
        phase: 5,
        keywords: ['truck', 'tanker', 'driver', 'fleet'],
      },
    ],
  },
  {
    label: 'Compliance',
    items: [
      {
        key: 'tax',
        path: 'tax',
        label: 'Tax rules',
        icon: 'tax',
        phase: 3,
        capability: 'tax.manage',
        keywords: ['sales tax', 'further tax'],
      },
      {
        key: 'reports',
        path: 'reports',
        label: 'Reports',
        icon: 'reports',
        phase: 6,
        capability: 'reports.view',
      },
      {
        key: 'periods',
        path: 'periods',
        label: 'Monthly records',
        icon: 'periods',
        phase: 7,
        keywords: ['close month', 'archive'],
      },
      {
        key: 'activity',
        path: 'activity',
        label: 'Activity',
        icon: 'activity',
        phase: 7,
        capability: 'members.manage',
        keywords: ['audit'],
      },
    ],
  },
  {
    label: 'Administration',
    items: [
      {
        key: 'settings',
        path: 'settings',
        label: 'Organization',
        icon: 'settings',
        phase: 1,
        keywords: ['profile', 'ntn', 'logo'],
      },
      {
        key: 'members',
        path: 'settings/members',
        label: 'Users & roles',
        icon: 'members',
        phase: 1,
        keywords: ['invite', 'team'],
      },
      {
        key: 'documents',
        path: 'settings/documents',
        label: 'Documents',
        icon: 'sales',
        phase: 7,
        keywords: ['terms', 'bank details', 'footer', 'invoice template'],
      },
      {
        key: 'fbr',
        path: 'settings/fbr',
        label: 'FBR e-invoicing',
        icon: 'tax',
        phase: 4,
        capability: 'settings.manage',
        keywords: ['digital invoicing', 'pral', 'token', 'irn'],
      },
    ],
  },
];

export const ALL_MODULES: ModuleDef[] = MODULE_GROUPS.flatMap((g) => g.items);

/** Find the module for a pathname below the org slug (longest prefix wins). */
export function findModule(subPath: string): ModuleDef | undefined {
  const clean = subPath.replace(/^\/+|\/+$/g, '');
  return [...ALL_MODULES]
    .sort((a, b) => b.path.length - a.path.length)
    .find((m) =>
      m.path === '' ? clean === '' : clean === m.path || clean.startsWith(`${m.path}/`),
    );
}
