'use client';
import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { DataTable, type ColumnMeta } from '@/components/data-table/data-table';
import {
  ExportMenu,
  SearchFilter,
  SelectFilter,
  ToggleFilter,
} from '@/components/data-table/toolbar';
import { useCan, useOrg, useOrgFormat } from '@/components/shared/org-context';

export interface StockRow {
  product_id: string;
  warehouse_id: string;
  sku: string;
  product_name: string;
  base_unit_code: string;
  warehouse_name: string;
  qty: number;
  avg_cost: number;
  value: number;
  reorder_level: number;
}

type Opt = { value: string; label: string };

export function StockTable({
  rows,
  total,
  page,
  size,
  sort,
  dir,
  warehouses,
  categories,
}: {
  rows: StockRow[];
  total: number;
  page: number;
  size: number;
  sort: string;
  dir: 'asc' | 'desc';
  warehouses: Opt[];
  categories: Opt[];
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const canCost = useCan('stock.viewCost');
  const columns: ColumnDef<StockRow>[] = [
    {
      id: 'product',
      header: 'Product',
      enableHiding: false,
      meta: { sortKey: 'product_name', label: 'Product' } satisfies ColumnMeta,
      cell: ({ row: { original: r } }) => (
        <span className="flex flex-col">
          <span>{r.product_name}</span>
          <span className="font-mono text-xs font-normal text-muted-foreground">{r.sku}</span>
        </span>
      ),
    },
    {
      id: 'warehouse',
      header: 'Warehouse',
      meta: { sortKey: 'warehouse_name', label: 'Warehouse' },
      cell: ({ row }) => row.original.warehouse_name,
    },
    {
      id: 'qty',
      header: 'Quantity',
      meta: { sortKey: 'qty', align: 'right', label: 'Quantity' },
      cell: ({ row: { original: r } }) => (
        <span className={r.qty < 0 ? 'text-destructive' : undefined}>
          {fmt.qty(r.qty, r.base_unit_code)}
          {r.reorder_level > 0 && r.qty <= r.reorder_level && (
            <Badge variant="destructive" className="ml-2">
              Low
            </Badge>
          )}
        </span>
      ),
    },
    ...(canCost
      ? ([
          {
            id: 'avg',
            header: 'Avg cost',
            meta: { align: 'right', label: 'Average cost' },
            cell: ({ row }) => fmt.amount(row.original.avg_cost),
          },
          {
            id: 'value',
            header: 'Value',
            meta: { sortKey: 'value', align: 'right', label: 'Value' },
            cell: ({ row }) => fmt.amount(row.original.value),
          },
        ] satisfies ColumnDef<StockRow>[])
      : []),
  ];
  return (
    <DataTable
      tableId="stock"
      columns={columns}
      data={rows}
      total={total}
      page={page}
      size={size}
      sort={sort}
      dir={dir}
      getRowId={(r) => `${r.product_id}:${r.warehouse_id}`}
      rowHref={(r) => `/${org.slug}/products/${r.product_id}?tab=stock`}
      empty="No stock yet. Record opening stock to get started."
      toolbar={
        <>
          <SearchFilter placeholder="Search product or SKU…" />
          <SelectFilter param="warehouse" label="Warehouse" options={warehouses} />
          <SelectFilter param="category" label="Category" options={categories} />
          <ToggleFilter param="nonzero" label="Include zero" />
          <ExportMenu href={`/api/export/stock?org=${org.id}`} />
        </>
      }
    />
  );
}
