'use client';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Truck, UserRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type ColumnMeta } from '@/components/data-table/data-table';
import {
  ExportMenu,
  SearchFilter,
  SelectFilter,
  StatusFilter,
} from '@/components/data-table/toolbar';
import { EmptyState } from '@/components/shared/empty-state';
import { useCan, useOrg, useOrgFormat } from '@/components/shared/org-context';

export interface PartyListRow {
  id: string;
  code: string | null;
  name: string;
  is_customer: boolean;
  is_supplier: boolean;
  tax_status: string;
  ntn: string | null;
  strn: string | null;
  cnic: string | null;
  contact_person: string | null;
  phone: string | null;
  address: unknown;
  credit_limit: number | null;
  opening_balance: number;
  opening_balance_direction: string;
  archived_at: string | null;
}

export function PartiesTable({
  kind,
  rows,
  total,
  page,
  size,
  sort,
  dir,
  hasAny,
}: {
  kind: 'customers' | 'suppliers';
  rows: PartyListRow[];
  total: number;
  page: number;
  size: number;
  sort: string;
  dir: 'asc' | 'desc';
  hasAny: boolean;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const canWrite = useCan('parties.write');
  const noun = kind === 'customers' ? 'customer' : 'supplier';

  const columns: ColumnDef<PartyListRow>[] = [
    {
      id: 'name',
      header: 'Name',
      enableHiding: false,
      meta: { sortKey: 'name', label: 'Name' } satisfies ColumnMeta,
      cell: ({ row: { original: p } }) => (
        <span className="flex flex-col">
          <span>
            {p.name}
            {p.is_customer && p.is_supplier && (
              <Badge variant="outline" className="ml-2">
                Both
              </Badge>
            )}
          </span>
          {p.code && (
            <span className="font-mono text-xs font-normal text-muted-foreground">{p.code}</span>
          )}
        </span>
      ),
    },
    {
      id: 'tax',
      header: 'Tax status',
      meta: { label: 'Tax status' },
      cell: ({ row: { original: p } }) => (
        <span className="flex flex-col">
          <Badge variant={p.tax_status === 'registered' ? 'success' : 'secondary'}>
            {p.tax_status === 'registered' ? 'Registered' : 'Unregistered'}
          </Badge>
          <span className="mt-0.5 font-mono text-xs text-muted-foreground">
            {p.ntn ?? p.strn ?? p.cnic ?? ''}
          </span>
        </span>
      ),
    },
    {
      id: 'contact',
      header: 'Contact',
      meta: { label: 'Contact' },
      cell: ({ row: { original: p } }) => (
        <span className="flex flex-col">
          <span>{p.contact_person ?? '—'}</span>
          <span className="text-xs text-muted-foreground">{p.phone ?? ''}</span>
        </span>
      ),
    },
    {
      id: 'city',
      header: 'City',
      meta: { label: 'City' },
      cell: ({ row }) => (row.original.address as { city?: string } | null)?.city ?? '—',
    },
    ...(kind === 'customers'
      ? ([
          {
            id: 'credit',
            header: 'Credit limit',
            meta: { sortKey: 'credit_limit', align: 'right', label: 'Credit limit' },
            cell: ({ row }) => fmt.amount(row.original.credit_limit),
          },
        ] satisfies ColumnDef<PartyListRow>[])
      : []),
    {
      id: 'opening',
      header: 'Opening balance',
      meta: { sortKey: 'opening_balance', align: 'right', label: 'Opening balance' },
      cell: ({ row: { original: p } }) => (
        <>
          {fmt.amount(p.opening_balance)}
          {p.opening_balance > 0 && (
            <span className="ml-1 text-xs text-muted-foreground">
              {p.opening_balance_direction === 'receivable' ? 'Dr' : 'Cr'}
            </span>
          )}
        </>
      ),
    },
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
        icon={kind === 'customers' ? UserRound : Truck}
        title={`No ${kind} yet`}
        description={
          kind === 'customers'
            ? 'Add the businesses and people you sell to.'
            : 'Add the businesses you buy from.'
        }
        action={
          canWrite ? (
            <Button asChild>
              <Link href={`/${org.slug}/${kind}/new`}>
                <Plus /> Add {noun}
              </Link>
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <DataTable
      tableId={kind}
      columns={columns}
      data={rows}
      total={total}
      page={page}
      size={size}
      sort={sort}
      dir={dir}
      getRowId={(r) => r.id}
      rowHref={(r) => `/${org.slug}/${kind}/${r.id}`}
      empty={`No ${kind} match these filters.`}
      toolbar={
        <>
          <SearchFilter placeholder="Search name, code, NTN, phone…" />
          <SelectFilter
            param="tax"
            label="Tax status"
            options={[
              { value: 'registered', label: 'Registered' },
              { value: 'unregistered', label: 'Unregistered' },
            ]}
          />
          <StatusFilter />
          <ExportMenu href={`/api/export/${kind}?org=${org.id}`} />
        </>
      }
    />
  );
}
