'use client';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { FileText, Plus } from 'lucide-react';
import { canDeleteEntries, type InvoiceKind, type InvoiceStatus } from '@erp/shared';
import { Button } from '@/components/ui/button';
import { DataTable, type ColumnMeta } from '@/components/data-table/data-table';
import { ExportMenu, SearchFilter, SelectFilter } from '@/components/data-table/toolbar';
import { EmptyState } from '@/components/shared/empty-state';
import { useOrg, useOrgFormat } from '@/components/shared/org-context';
import { OwnerDeleteButton } from '@/components/shared/owner-delete-button';
import { SECTIONS, type InvoiceSection } from '../config';
import { InvoiceStatusBadge } from './status-badge';

export interface InvoiceRow {
  id: string | null;
  kind: InvoiceKind | null;
  status: InvoiceStatus | null;
  number: string | null;
  doc_date: string | null;
  due_date: string | null;
  party_name: string | null;
  party_code: string | null;
  supplier_reference: string | null;
  original_number: string | null;
  grand_total: number | null;
  balance: number | null;
  is_overdue: boolean | null;
}

export function InvoicesTable({
  section,
  kind,
  rows,
  total,
  page,
  size,
  sort,
  dir,
  hasAny,
  canWrite,
}: {
  section: InvoiceSection;
  kind: InvoiceKind;
  rows: InvoiceRow[];
  total: number;
  page: number;
  size: number;
  sort: string;
  dir: 'asc' | 'desc';
  hasAny: boolean;
  canWrite: boolean;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const cfg = SECTIONS[section];
  const isNote = kind === 'credit_note' || kind === 'debit_note';
  const showBalance = kind === 'sale' || kind === 'purchase';

  const columns: ColumnDef<InvoiceRow>[] = [
    {
      id: 'number',
      header: 'Number',
      enableHiding: false,
      meta: { sortKey: 'number', label: 'Number' } satisfies ColumnMeta,
      cell: ({ row: { original: r } }) => (
        <span className="flex flex-col">
          <span className="font-mono">
            {r.number ?? <span className="text-muted-foreground">Draft</span>}
          </span>
          {r.supplier_reference && (
            <span className="text-xs text-muted-foreground">Ref {r.supplier_reference}</span>
          )}
          {isNote && r.original_number && (
            <span className="text-xs text-muted-foreground">Against {r.original_number}</span>
          )}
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
      id: 'party',
      header: cfg.partyRole === 'customer' ? 'Customer' : 'Supplier',
      meta: { sortKey: 'party_name', label: 'Party' },
      cell: ({ row }) => row.original.party_name ?? '—',
    },
    {
      id: 'status',
      header: 'Status',
      meta: { label: 'Status' },
      cell: ({ row: { original: r } }) =>
        r.status ? (
          <InvoiceStatusBadge status={r.status} kind={r.kind ?? undefined} overdue={r.is_overdue} />
        ) : null,
    },
    ...(showBalance
      ? ([
          {
            id: 'due',
            header: 'Due',
            meta: { sortKey: 'due_date', label: 'Due date' },
            cell: ({ row }) => fmt.date(row.original.due_date),
          },
        ] satisfies ColumnDef<InvoiceRow>[])
      : []),
    {
      id: 'total',
      header: 'Total',
      meta: { sortKey: 'grand_total', align: 'right', label: 'Total' },
      cell: ({ row }) => fmt.amount(row.original.grand_total),
    },
    ...(showBalance
      ? ([
          {
            id: 'balance',
            header: 'Balance',
            meta: { sortKey: 'balance', align: 'right', label: 'Balance' },
            cell: ({ row }) => fmt.amount(row.original.balance),
          },
        ] satisfies ColumnDef<InvoiceRow>[])
      : []),
    ...(canDeleteEntries(org.role)
      ? ([
          {
            id: 'delete',
            header: () => <span className="sr-only">Delete</span>,
            enableHiding: false,
            meta: { align: 'right', label: 'Delete' },
            cell: ({ row: { original: r } }) =>
              r.id ? (
                <OwnerDeleteButton
                  kind="invoice"
                  id={r.id}
                  label={r.number ?? 'this draft'}
                  compact
                />
              ) : null,
          },
        ] satisfies ColumnDef<InvoiceRow>[])
      : []),
  ];

  const statusOptions =
    kind === 'quotation'
      ? [
          { value: 'draft', label: 'Draft' },
          { value: 'posted', label: 'Issued' },
          { value: 'converted', label: 'Converted' },
          { value: 'cancelled', label: 'Cancelled' },
        ]
      : [
          { value: 'draft', label: 'Draft' },
          { value: 'posted', label: 'Posted' },
          { value: 'cancelled', label: 'Cancelled' },
          ...(showBalance ? [{ value: 'overdue', label: 'Overdue' }] : []),
        ];

  if (!hasAny) {
    return (
      <EmptyState
        icon={FileText}
        title={
          isNote
            ? `No ${kind === 'credit_note' ? 'credit' : 'debit'} notes yet`
            : `No ${cfg.title.toLowerCase()} yet`
        }
        description={isNote ? 'Create one from a posted invoice with “Return”.' : cfg.description}
        action={
          canWrite && !isNote ? (
            <Button asChild>
              <Link href={`/${org.slug}/${section}/new`}>
                <Plus /> {cfg.newLabel}
              </Link>
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <DataTable
      tableId={`invoices-${kind}`}
      columns={columns}
      data={rows}
      total={total}
      page={page}
      size={size}
      sort={sort}
      dir={dir}
      getRowId={(r) => r.id ?? ''}
      rowHref={(r) => `/${org.slug}/${section}/${r.id ?? ''}`}
      empty="No documents match these filters."
      toolbar={
        <>
          <SearchFilter placeholder="Search number, party, ref…" />
          <SelectFilter param="state" label="Status" options={statusOptions} />
          <ExportMenu href={`/api/export/invoices?org=${org.id}&type=${kind}`} />
        </>
      }
    />
  );
}
