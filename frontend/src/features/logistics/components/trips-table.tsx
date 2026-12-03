'use client';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Route } from 'lucide-react';
import { TRIP_STATUS_LABELS, TRIP_STATUSES, type TripStatus } from '@erp/shared';
import { Button } from '@/components/ui/button';
import { DataTable, type ColumnMeta } from '@/components/data-table/data-table';
import { ExportMenu, SearchFilter, SelectFilter } from '@/components/data-table/toolbar';
import { EmptyState } from '@/components/shared/empty-state';
import { useOrg, useOrgFormat } from '@/components/shared/org-context';
import { TripStatusBadge } from './badges';

export interface TripTableRow {
  id: string;
  number: string;
  status: TripStatus;
  trip_date: string;
  registration_no: string | null;
  driver_name: string | null;
  customers: string | null;
  stops: number | null;
  delivered: number | null;
  liters: number | null;
  kg: number | null;
  invoice_value: number | null;
  distance_km: number | null;
}

export function TripsTable({
  rows,
  total,
  page,
  size,
  sort,
  dir,
  hasAny,
  canWrite,
  vehicles,
}: {
  rows: TripTableRow[];
  total: number;
  page: number;
  size: number;
  sort: string;
  dir: 'asc' | 'desc';
  hasAny: boolean;
  canWrite: boolean;
  vehicles: { id: string; registration_no: string }[];
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const columns: ColumnDef<TripTableRow>[] = [
    {
      id: 'number',
      header: 'Trip',
      enableHiding: false,
      meta: { sortKey: 'number', label: 'Trip' } satisfies ColumnMeta,
      cell: ({ row }) => <span className="font-mono">{row.original.number}</span>,
    },
    {
      id: 'date',
      header: 'Date',
      meta: { sortKey: 'trip_date', label: 'Date' },
      cell: ({ row }) => fmt.date(row.original.trip_date),
    },
    {
      id: 'vehicle',
      header: 'Vehicle',
      meta: { sortKey: 'registration_no', label: 'Vehicle' },
      cell: ({ row: { original: r } }) => (
        <span className="flex flex-col">
          <span className="font-mono">{r.registration_no}</span>
          {r.driver_name && <span className="text-xs text-muted-foreground">{r.driver_name}</span>}
        </span>
      ),
    },
    {
      id: 'customers',
      header: 'Deliveries',
      meta: { label: 'Deliveries' },
      cell: ({ row: { original: r } }) => (
        <span className="flex flex-col">
          <span className="line-clamp-1 text-xs">{r.customers ?? '—'}</span>
          <span className="text-xs text-muted-foreground">
            {r.delivered ?? 0}/{r.stops ?? 0} delivered
          </span>
        </span>
      ),
    },
    {
      id: 'load',
      header: 'Load',
      meta: { sortKey: 'liters', align: 'right', label: 'Load' },
      cell: ({ row: { original: r } }) =>
        [r.liters ? fmt.qty(r.liters, 'L') : null, r.kg ? fmt.qty(r.kg, 'kg') : null]
          .filter(Boolean)
          .join(' · ') || '—',
    },
    {
      id: 'value',
      header: 'Invoice value',
      meta: { align: 'right', label: 'Invoice value', hidden: true },
      cell: ({ row }) => fmt.amount(row.original.invoice_value),
    },
    {
      id: 'km',
      header: 'Km',
      meta: { align: 'right', label: 'Km', hidden: true },
      cell: ({ row }) =>
        row.original.distance_km === null ? '—' : fmt.qty(row.original.distance_km),
    },
    {
      id: 'status',
      header: 'Status',
      meta: { label: 'Status' },
      cell: ({ row }) => <TripStatusBadge status={row.original.status} />,
    },
  ];

  if (!hasAny) {
    return (
      <EmptyState
        icon={Route}
        title="No delivery trips yet"
        description="Plan a trip: pick a vehicle, load the posted invoices it will deliver, dispatch it, then mark each delivery."
        action={
          canWrite ? (
            <Button asChild>
              <Link href={`/${org.slug}/logistics/trips/new`}>
                <Plus /> New trip
              </Link>
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <DataTable
      tableId="trips"
      columns={columns}
      data={rows}
      total={total}
      page={page}
      size={size}
      sort={sort}
      dir={dir}
      getRowId={(r) => r.id}
      rowHref={(r) => `/${org.slug}/logistics/trips/${r.id}`}
      empty="No trips match these filters."
      toolbar={
        <>
          <SearchFilter placeholder="Search trip, vehicle, driver, customer…" />
          <SelectFilter
            param="status"
            label="Status"
            options={TRIP_STATUSES.map((s) => ({ value: s, label: TRIP_STATUS_LABELS[s] }))}
          />
          <SelectFilter
            param="vehicle"
            label="Vehicle"
            options={vehicles.map((v) => ({ value: v.id, label: v.registration_no }))}
          />
          <ExportMenu href={`/api/export/trips?org=${org.id}`} />
        </>
      }
    />
  );
}
