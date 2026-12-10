'use client';
import type { ColumnDef } from '@tanstack/react-table';
import { canDeleteEntries, MOVEMENT_LABELS, MOVEMENT_TYPES, type MovementType } from '@erp/shared';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { DataTable, type ColumnMeta } from '@/components/data-table/data-table';
import { ExportMenu, SearchFilter, SelectFilter } from '@/components/data-table/toolbar';
import { useUrlState } from '@/components/data-table/use-url-state';
import { useCan, useOrg, useOrgFormat } from '@/components/shared/org-context';
import { OwnerDeleteButton } from '@/components/shared/owner-delete-button';

export interface MovementRow {
  id: string;
  product_id: string;
  movement_date: string;
  movement_type: string;
  sku: string;
  product_name: string;
  warehouse_name: string;
  base_unit_code: string;
  qty: number;
  unit_cost: number | null;
  value: number;
  reason: string | null;
  created_by_name: string | null;
  /** Set when the movement belongs to a document (invoice, production order). */
  reference_id?: string | null;
}

function DateRange() {
  const { params, set } = useUrlState();
  return (
    <div className="flex items-center gap-1">
      <Input
        type="date"
        aria-label="From date"
        className="h-9 w-36"
        value={params.get('from') ?? ''}
        onChange={(e) => {
          set({ from: e.target.value || null });
        }}
      />
      <span className="text-muted-foreground">–</span>
      <Input
        type="date"
        aria-label="To date"
        className="h-9 w-36"
        value={params.get('to') ?? ''}
        onChange={(e) => {
          set({ to: e.target.value || null });
        }}
      />
    </div>
  );
}

export function MovementsTable({
  rows,
  total,
  page,
  size,
  sort,
  dir,
  warehouses,
}: {
  rows: MovementRow[];
  total: number;
  page: number;
  size: number;
  sort: string;
  dir: 'asc' | 'desc';
  warehouses: { value: string; label: string }[];
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const canCost = useCan('stock.viewCost');
  const columns: ColumnDef<MovementRow>[] = [
    {
      id: 'date',
      header: 'Date',
      enableHiding: false,
      meta: {
        sortKey: 'movement_date',
        label: 'Date',
        className: 'whitespace-nowrap',
      } satisfies ColumnMeta,
      cell: ({ row }) => fmt.date(row.original.movement_date),
    },
    {
      id: 'type',
      header: 'Type',
      meta: { label: 'Type' },
      cell: ({ row }) => (
        <Badge variant="secondary">
          {MOVEMENT_LABELS[row.original.movement_type as MovementType]}
        </Badge>
      ),
    },
    {
      id: 'product',
      header: 'Product',
      meta: { sortKey: 'product_name', label: 'Product' },
      cell: ({ row: { original: r } }) => (
        <span className="flex flex-col">
          <span>{r.product_name}</span>
          <span className="font-mono text-xs text-muted-foreground">{r.sku}</span>
        </span>
      ),
    },
    {
      id: 'warehouse',
      header: 'Warehouse',
      meta: { label: 'Warehouse' },
      cell: ({ row }) => row.original.warehouse_name,
    },
    {
      id: 'qty',
      header: 'Quantity',
      meta: { sortKey: 'qty', align: 'right', label: 'Quantity' },
      cell: ({ row: { original: r } }) => (
        <span className={r.qty < 0 ? 'text-destructive' : 'text-success'}>
          {r.qty > 0 ? '+' : ''}
          {fmt.qty(r.qty, r.base_unit_code)}
        </span>
      ),
    },
    ...(canCost
      ? ([
          {
            id: 'cost',
            header: 'Unit cost',
            meta: { align: 'right', label: 'Unit cost', hidden: true },
            cell: ({ row }) => fmt.amount(row.original.unit_cost),
          },
          {
            id: 'value',
            header: 'Value',
            meta: { sortKey: 'value', align: 'right', label: 'Value' },
            cell: ({ row }) => fmt.amount(row.original.value),
          },
        ] satisfies ColumnDef<MovementRow>[])
      : []),
    {
      id: 'reason',
      header: 'Reason',
      meta: { label: 'Reason' },
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.reason ?? '—'}</span>
      ),
    },
    {
      id: 'by',
      header: 'By',
      meta: { label: 'Recorded by', hidden: true },
      cell: ({ row }) => row.original.created_by_name ?? '—',
    },
    ...(canDeleteEntries(org.role)
      ? ([
          {
            id: 'delete',
            header: () => <span className="sr-only">Delete</span>,
            enableHiding: false,
            meta: { align: 'right', label: 'Delete' },
            // Movements of documents are deleted with their document.
            cell: ({ row: { original: r } }) =>
              r.reference_id ? null : (
                <OwnerDeleteButton
                  kind="stock_movement"
                  id={r.id}
                  label={`${MOVEMENT_LABELS[r.movement_type as MovementType]} of ${r.product_name}`}
                  compact
                />
              ),
          },
        ] satisfies ColumnDef<MovementRow>[])
      : []),
  ];
  return (
    <DataTable
      tableId="movements"
      columns={columns}
      data={rows}
      total={total}
      page={page}
      size={size}
      sort={sort}
      dir={dir}
      getRowId={(r) => r.id}
      empty="No movements match these filters."
      toolbar={
        <>
          <SearchFilter placeholder="Search product, SKU or reason…" />
          <SelectFilter
            param="type"
            label="Type"
            options={MOVEMENT_TYPES.map((t) => ({ value: t, label: MOVEMENT_LABELS[t] }))}
          />
          <SelectFilter param="warehouse" label="Warehouse" options={warehouses} />
          <DateRange />
          <ExportMenu href={`/api/export/movements?org=${org.id}`} />
        </>
      }
    />
  );
}
