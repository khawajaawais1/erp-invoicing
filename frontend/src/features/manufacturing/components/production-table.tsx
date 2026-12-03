'use client';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Factory, Plus } from 'lucide-react';
import { PRODUCTION_STATUS_LABELS, type ProductionStatus } from '@erp/shared';
import { Button } from '@/components/ui/button';
import { DataTable, type ColumnMeta } from '@/components/data-table/data-table';
import { ExportMenu, SearchFilter, SelectFilter } from '@/components/data-table/toolbar';
import { EmptyState } from '@/components/shared/empty-state';
import { useOrg, useOrgFormat } from '@/components/shared/org-context';
import { ProductionStatusBadge } from './status-badge';

export interface ProductionTableRow {
  id: string | null;
  number: string | null;
  status: ProductionStatus | null;
  doc_date: string | null;
  product_name: string | null;
  sku: string | null;
  output_qty: number | null;
  unit_code: string | null;
  warehouse_name: string | null;
  materials: string | null;
  total_cost: number | null;
  unit_cost: number | null;
}

export function ProductionTable({
  rows,
  total,
  page,
  size,
  sort,
  dir,
  hasAny,
  canWrite,
  showCost,
}: {
  rows: ProductionTableRow[];
  total: number;
  page: number;
  size: number;
  sort: string;
  dir: 'asc' | 'desc';
  hasAny: boolean;
  canWrite: boolean;
  showCost: boolean;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const columns: ColumnDef<ProductionTableRow>[] = [
    {
      id: 'number',
      header: 'Number',
      enableHiding: false,
      meta: { sortKey: 'number', label: 'Number' } satisfies ColumnMeta,
      cell: ({ row }) => (
        <span className="font-mono">
          {row.original.number ?? <span className="text-muted-foreground">Draft</span>}
        </span>
      ),
    },
    {
      id: 'date',
      header: 'Date',
      meta: { sortKey: 'doc_date', label: 'Date' },
      cell: ({ row }) => fmt.date(row.original.doc_date),
    },
    {
      id: 'product',
      header: 'Product made',
      meta: { sortKey: 'product_name', label: 'Product' },
      cell: ({ row: { original: r } }) => (
        <span className="flex flex-col">
          <span>{r.product_name}</span>
          <span className="font-mono text-xs text-muted-foreground">{r.sku}</span>
        </span>
      ),
    },
    {
      id: 'qty',
      header: 'Quantity',
      meta: { align: 'right', label: 'Quantity' },
      cell: ({ row: { original: r } }) => fmt.qty(r.output_qty, r.unit_code ?? undefined),
    },
    {
      id: 'materials',
      header: 'Materials',
      meta: { label: 'Materials' },
      cell: ({ row }) => (
        <span className="line-clamp-2 text-xs text-muted-foreground">
          {row.original.materials ?? '—'}
        </span>
      ),
    },
    {
      id: 'warehouse',
      header: 'Warehouse',
      meta: { label: 'Warehouse', hidden: true },
      cell: ({ row }) => row.original.warehouse_name ?? '—',
    },
    {
      id: 'status',
      header: 'Status',
      meta: { label: 'Status' },
      cell: ({ row }) =>
        row.original.status ? <ProductionStatusBadge status={row.original.status} /> : null,
    },
    ...(showCost
      ? ([
          {
            id: 'total_cost',
            header: 'Total cost',
            meta: { sortKey: 'total_cost', align: 'right', label: 'Total cost' },
            cell: ({ row }) => fmt.amount(row.original.total_cost),
          },
        ] satisfies ColumnDef<ProductionTableRow>[])
      : []),
  ];

  if (!hasAny) {
    return (
      <EmptyState
        icon={Factory}
        title="No production yet"
        description="Set up a recipe for a product you make, then record each batch here. Materials leave stock and the finished product enters it at its real cost."
        action={
          canWrite ? (
            <div className="flex gap-2">
              <Button variant="outline" asChild>
                <Link href={`/${org.slug}/manufacturing/recipes/new`}>New recipe</Link>
              </Button>
              <Button asChild>
                <Link href={`/${org.slug}/manufacturing/new`}>
                  <Plus /> New production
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
      tableId="production"
      columns={columns}
      data={rows}
      total={total}
      page={page}
      size={size}
      sort={sort}
      dir={dir}
      getRowId={(r) => r.id ?? ''}
      rowHref={(r) => `/${org.slug}/manufacturing/${r.id ?? ''}`}
      empty="No production orders match these filters."
      toolbar={
        <>
          <SearchFilter placeholder="Search number, product, material…" />
          <SelectFilter
            param="status"
            label="Status"
            options={(['draft', 'completed', 'reversed'] as const).map((s) => ({
              value: s,
              label: PRODUCTION_STATUS_LABELS[s],
            }))}
          />
          <ExportMenu href={`/api/export/production?org=${org.id}`} />
        </>
      }
    />
  );
}
