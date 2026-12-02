'use client';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Wallet } from 'lucide-react';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type PaymentDirection,
  type PaymentMethod,
} from '@erp/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type ColumnMeta } from '@/components/data-table/data-table';
import { ExportMenu, SearchFilter, SelectFilter } from '@/components/data-table/toolbar';
import { EmptyState } from '@/components/shared/empty-state';
import { useOrg, useOrgFormat } from '@/components/shared/org-context';

export interface PaymentRow {
  id: string | null;
  number: string | null;
  status: 'posted' | 'void' | null;
  payment_date: string | null;
  party_name: string | null;
  method: PaymentMethod | null;
  reference: string | null;
  amount: number | null;
  withheld_amount: number | null;
  unallocated: number | null;
  invoice_numbers: string | null;
}

export function PaymentsTable({
  direction,
  rows,
  total,
  page,
  size,
  sort,
  dir,
  hasAny,
  canWrite,
}: {
  direction: PaymentDirection;
  rows: PaymentRow[];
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
  const isReceipt = direction === 'receipt';
  const newHref = `/${org.slug}/payments/new${isReceipt ? '' : '?direction=payment'}`;

  const columns: ColumnDef<PaymentRow>[] = [
    {
      id: 'number',
      header: 'Number',
      enableHiding: false,
      meta: { sortKey: 'number', label: 'Number' } satisfies ColumnMeta,
      cell: ({ row }) => <span className="font-mono">{row.original.number}</span>,
    },
    {
      id: 'date',
      header: 'Date',
      meta: { sortKey: 'payment_date', label: 'Date' },
      cell: ({ row }) => fmt.date(row.original.payment_date),
    },
    {
      id: 'party',
      header: isReceipt ? 'Customer' : 'Supplier',
      meta: { sortKey: 'party_name', label: 'Party' },
      cell: ({ row }) => row.original.party_name ?? '—',
    },
    {
      id: 'method',
      header: 'Method',
      meta: { label: 'Method' },
      cell: ({ row: { original: r } }) => (
        <span className="flex flex-col">
          <span>{r.method ? PAYMENT_METHOD_LABELS[r.method] : '—'}</span>
          {r.reference && <span className="text-xs text-muted-foreground">{r.reference}</span>}
        </span>
      ),
    },
    {
      id: 'invoices',
      header: 'Invoices',
      meta: { label: 'Invoices' },
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.invoice_numbers ?? '—'}</span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      meta: { label: 'Status' },
      cell: ({ row: { original: r } }) =>
        r.status === 'void' ? (
          <Badge variant="destructive">Void</Badge>
        ) : (r.unallocated ?? 0) > 0 ? (
          <Badge variant="warning">On account</Badge>
        ) : (
          <Badge variant="success">Allocated</Badge>
        ),
    },
    {
      id: 'amount',
      header: 'Amount',
      meta: { sortKey: 'amount', align: 'right', label: 'Amount' },
      cell: ({ row }) => fmt.amount(row.original.amount),
    },
    {
      id: 'withheld',
      header: 'Tax withheld',
      meta: { align: 'right', label: 'Tax withheld', hidden: true },
      cell: ({ row }) => fmt.amount(row.original.withheld_amount),
    },
    {
      id: 'unallocated',
      header: 'On account',
      meta: { sortKey: 'unallocated', align: 'right', label: 'On account' },
      cell: ({ row }) => fmt.amount(row.original.unallocated),
    },
  ];

  if (!hasAny) {
    return (
      <EmptyState
        icon={Wallet}
        title={isReceipt ? 'No receipts yet' : 'No supplier payments yet'}
        description={
          isReceipt
            ? 'Record money received from customers and match it to their invoices.'
            : 'Record money paid to suppliers against their invoices.'
        }
        action={
          canWrite ? (
            <Button asChild>
              <Link href={newHref}>
                <Plus /> {isReceipt ? 'Record receipt' : 'Record payment'}
              </Link>
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <DataTable
      tableId={`payments-${direction}`}
      columns={columns}
      data={rows}
      total={total}
      page={page}
      size={size}
      sort={sort}
      dir={dir}
      getRowId={(r) => r.id ?? ''}
      rowHref={(r) => `/${org.slug}/payments/${r.id ?? ''}`}
      empty="No payments match these filters."
      toolbar={
        <>
          <SearchFilter placeholder="Search number, party, ref, invoice…" />
          <SelectFilter
            param="state"
            label="Status"
            options={[
              { value: 'posted', label: 'Active' },
              { value: 'on_account', label: 'On account' },
              { value: 'void', label: 'Void' },
            ]}
          />
          <SelectFilter
            param="method"
            label="Method"
            options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))}
          />
          <ExportMenu href={`/api/export/payments?org=${org.id}&type=${direction}`} />
        </>
      }
    />
  );
}
