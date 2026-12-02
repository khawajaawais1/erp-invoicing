'use client';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Package, Plus, Upload } from 'lucide-react';
import { TAX_CATEGORY_LABELS, type TaxCategory } from '@erp/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type ColumnMeta } from '@/components/data-table/data-table';
import {
  ExportMenu,
  SearchFilter,
  SelectFilter,
  StatusFilter,
  ToggleFilter,
} from '@/components/data-table/toolbar';
import { EmptyState } from '@/components/shared/empty-state';
import { useCan, useOrg, useOrgFormat } from '@/components/shared/org-context';

export interface ProductRow {
  id: string;
  sku: string;
  name: string;
  category_name: string | null;
  brand_name: string | null;
  hs_code: string | null;
  base_unit_code: string;
  tax_category: string;
  sale_rate: number;
  purchase_rate: number;
  avg_cost: number;
  qty_on_hand: number;
  stock_value: number;
  reorder_level: number;
  is_low_stock: boolean;
  track_inventory: boolean;
  archived_at: string | null;
}

type Opt = { value: string; label: string };

export function ProductsTable({
  rows,
  total,
  page,
  size,
  sort,
  dir,
  categories,
  brands,
  hsCodes,
  hasAny,
}: {
  rows: ProductRow[];
  total: number;
  page: number;
  size: number;
  sort: string;
  dir: 'asc' | 'desc';
  categories: Opt[];
  brands: Opt[];
  hsCodes: Opt[];
  hasAny: boolean;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const canWrite = useCan('products.write');
  const canCost = useCan('stock.viewCost');

  const columns: ColumnDef<ProductRow>[] = [
    {
      id: 'name',
      header: 'Product',
      meta: { sortKey: 'name', label: 'Product' } satisfies ColumnMeta,
      enableHiding: false,
      cell: ({ row: { original: p } }) => (
        <span className="flex flex-col">
          <span>{p.name}</span>
          <span className="font-mono text-xs font-normal text-muted-foreground">{p.sku}</span>
        </span>
      ),
    },
    {
      id: 'category',
      header: 'Category',
      meta: { label: 'Category' },
      cell: ({ row }) => row.original.category_name ?? '—',
    },
    {
      id: 'brand',
      header: 'Brand',
      meta: { label: 'Brand', hidden: true },
      cell: ({ row }) => row.original.brand_name ?? '—',
    },
    {
      id: 'hs',
      header: 'HS code',
      meta: { label: 'HS code' },
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.hs_code ?? '—'}</span>,
    },
    {
      id: 'tax',
      header: 'Tax',
      meta: { label: 'Tax category', hidden: true },
      cell: ({ row }) => TAX_CATEGORY_LABELS[row.original.tax_category as TaxCategory],
    },
    {
      id: 'sale_rate',
      header: 'Sale rate',
      meta: { sortKey: 'sale_rate', align: 'right', label: 'Sale rate' },
      cell: ({ row }) => (
        <>
          {fmt.amount(row.original.sale_rate)}
          <span className="text-xs text-muted-foreground"> /{row.original.base_unit_code}</span>
        </>
      ),
    },
    ...(canCost
      ? ([
          {
            id: 'purchase_rate',
            header: 'Purchase rate',
            meta: {
              sortKey: 'purchase_rate',
              align: 'right',
              label: 'Purchase rate',
              hidden: true,
            },
            cell: ({ row }) => fmt.amount(row.original.purchase_rate),
          },
          {
            id: 'avg_cost',
            header: 'Avg cost',
            meta: { align: 'right', label: 'Average cost' },
            cell: ({ row }) => fmt.amount(row.original.avg_cost),
          },
        ] satisfies ColumnDef<ProductRow>[])
      : []),
    {
      id: 'qty',
      header: 'On hand',
      meta: { sortKey: 'qty_on_hand', align: 'right', label: 'On hand' },
      cell: ({ row: { original: p } }) =>
        p.track_inventory ? (
          <span className={p.is_low_stock ? 'font-medium text-destructive' : undefined}>
            {fmt.qty(p.qty_on_hand, p.base_unit_code)}
            {p.is_low_stock && (
              <Badge variant="destructive" className="ml-2">
                Low
              </Badge>
            )}
          </span>
        ) : (
          <span className="text-muted-foreground">not tracked</span>
        ),
    },
    ...(canCost
      ? ([
          {
            id: 'value',
            header: 'Stock value',
            meta: { sortKey: 'stock_value', align: 'right', label: 'Stock value' },
            cell: ({ row }) => fmt.amount(row.original.stock_value),
          },
        ] satisfies ColumnDef<ProductRow>[])
      : []),
    {
      id: 'status',
      header: 'Status',
      meta: { label: 'Status', hidden: true },
      cell: ({ row }) =>
        row.original.archived_at ? (
          <Badge variant="outline">Archived</Badge>
        ) : (
          <Badge variant="success">Active</Badge>
        ),
    },
  ];

  if (!hasAny) {
    return (
      <EmptyState
        icon={Package}
        title="No products yet"
        description="Add your first product, or import your whole list from Excel or CSV."
        action={
          canWrite ? (
            <div className="flex gap-2">
              <Button asChild>
                <Link href={`/${org.slug}/products/new`}>
                  <Plus /> Add product
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={`/${org.slug}/products/import`}>
                  <Upload /> Import
                </Link>
              </Button>
            </div>
          ) : undefined
        }
      />
    );
  }

  return (
    <DataTable
      tableId="products"
      columns={columns}
      data={rows}
      total={total}
      page={page}
      size={size}
      sort={sort}
      dir={dir}
      getRowId={(r) => r.id}
      rowHref={(r) => `/${org.slug}/products/${r.id}`}
      empty="No products match these filters."
      toolbar={
        <>
          <SearchFilter placeholder="Search name, SKU, barcode, HS…" />
          <SelectFilter param="category" label="Category" options={categories} />
          <SelectFilter param="brand" label="Brand" options={brands} />
          <SelectFilter param="hs" label="HS code" options={hsCodes} />
          <ToggleFilter param="low" label="Low stock" />
          <StatusFilter />
          <ExportMenu href={`/api/export/products?org=${org.id}`} />
        </>
      }
    />
  );
}
