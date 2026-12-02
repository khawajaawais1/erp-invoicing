/** Master-data tabs (plain module: usable from Server and Client Components). */
export const MASTER_TABS = [
  { key: 'categories', label: 'Categories' },
  { key: 'brands', label: 'Brands' },
  { key: 'hs-codes', label: 'HS codes' },
  { key: 'units', label: 'Units' },
  { key: 'warehouses', label: 'Warehouses' },
] as const;
export type MasterTab = (typeof MASTER_TABS)[number]['key'];
