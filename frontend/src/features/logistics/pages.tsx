import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Plus, Truck } from 'lucide-react';
import {
  can,
  dec,
  sum,
  TRIP_EXPENSE_LABELS,
  tripLoad,
  VEHICLE_TYPE_LABELS,
  type TripExpenseCategory,
  type VehicleType,
} from '@erp/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/shared/empty-state';
import { OwnerDeleteButton } from '@/components/shared/owner-delete-button';
import { PageHeader } from '@/components/shared/page-header';
import { requireOrg } from '@/lib/auth';
import { orgFormat } from '@/lib/format';
import { param, type SearchParams } from '@/lib/list';
import { createClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';
import { DeliveryBadge, TripStatusBadge } from './components/badges';
import { DeliveryButtons, TripActions } from './components/trip-actions';
import { TripEditor } from './components/trip-editor';
import { TripsTable } from './components/trips-table';
import { VehiclesManager } from './components/vehicles-manager';
import { getTrip, tripList, vehicleList } from './queries';

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const fmtOf = (org: { currency_code: string; locale: string; timezone: string }) =>
  orgFormat({ currencyCode: org.currency_code, locale: org.locale, timezone: org.timezone });
const todayIn = (tz: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());

function Tabs({ slug, current }: { slug: string; current: 'trips' | 'vehicles' }) {
  const tabs = [
    { key: 'trips', label: 'Delivery trips', href: `/${slug}/logistics/trips` },
    { key: 'vehicles', label: 'Vehicles', href: `/${slug}/logistics/vehicles` },
  ] as const;
  return (
    <nav aria-label="Logistics" className="mb-4 flex gap-1 border-b print:hidden">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? 'page' : undefined}
          className={cn(
            '-mb-px border-b-2 px-3 py-2 text-sm',
            t.key === current
              ? 'border-primary font-medium'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

async function warehouseOptions(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('warehouses')
    .select('id, name, is_default')
    .eq('organization_id', organizationId)
    .is('archived_at', null)
    .order('is_default', { ascending: false })
    .order('name');
  if (error) throw new Error(error.message);
  return data;
}

// ---------------------------------------------------------------- vehicles

export async function VehiclesPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const { org, role } = await requireOrg(orgSlug);
  const archived = param(sp, 'archived') === '1';
  const vehicles = await vehicleList(org.id, { archived });
  return (
    <>
      <PageHeader
        title="Logistics"
        description="Your vehicles and the trips that deliver your invoices."
      />
      <Tabs slug={org.slug} current="vehicles" />
      <VehiclesManager
        vehicles={vehicles}
        canWrite={can(role, 'vehicles.write')}
        showArchived={archived}
      />
    </>
  );
}

// ---------------------------------------------------------------- trips

export async function TripListPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const { org, role } = await requireOrg(orgSlug);
  const supabase = await createClient();
  const [{ rows, total, q }, any, vehicles] = await Promise.all([
    tripList(org.id, sp),
    supabase
      .from('trips')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', org.id),
    vehicleList(org.id),
  ]);
  const canWrite = can(role, 'vehicles.write');
  return (
    <>
      <PageHeader
        title="Logistics"
        description="Plan who delivers which invoices, then follow each trip until it's back."
        actions={
          canWrite && vehicles.length > 0 ? (
            <Button asChild>
              <Link href={`/${org.slug}/logistics/trips/new`}>
                <Plus /> New trip
              </Link>
            </Button>
          ) : undefined
        }
      />
      <Tabs slug={org.slug} current="trips" />
      {vehicles.length === 0 && (any.count ?? 0) === 0 ? (
        <EmptyState
          icon={Truck}
          title="Add a vehicle first"
          description="Trips need a vehicle. Add your tankers, trucks or pickups, own or hired."
          action={
            canWrite ? (
              <Button asChild>
                <Link href={`/${org.slug}/logistics/vehicles`}>
                  <Plus /> Add vehicle
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <TripsTable
          rows={rows}
          total={total}
          page={q.page}
          size={q.size}
          sort={q.sort}
          dir={q.dir}
          hasAny={(any.count ?? 0) > 0}
          canWrite={canWrite}
          vehicles={vehicles}
        />
      )}
    </>
  );
}

export async function TripNewPage({ orgSlug }: { orgSlug: string }) {
  const { org, role } = await requireOrg(orgSlug);
  if (!can(role, 'vehicles.write')) notFound();
  const [vehicles, warehouses] = await Promise.all([vehicleList(org.id), warehouseOptions(org.id)]);
  return (
    <>
      <PageHeader title="New delivery trip" />
      {vehicles.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="Add a vehicle first"
          description="Trips need a vehicle."
          action={
            <Button asChild>
              <Link href={`/${org.slug}/logistics/vehicles`}>
                <Plus /> Add vehicle
              </Link>
            </Button>
          }
        />
      ) : (
        <TripEditor
          vehicles={vehicles}
          warehouses={warehouses}
          showCost={can(role, 'stock.viewCost')}
          initial={{
            tripDate: todayIn(org.timezone),
            vehicleId: '',
            driverName: '',
            driverPhone: '',
            warehouseId: warehouses.find((w) => w.is_default)?.id ?? '',
            route: '',
            notes: '',
            stops: [],
            expenses: [],
          }}
        />
      )}
    </>
  );
}

export async function TripEditPage({ orgSlug, id }: { orgSlug: string; id: string }) {
  if (!isUuid(id)) notFound();
  const { org, role } = await requireOrg(orgSlug);
  if (!can(role, 'vehicles.write')) notFound();
  const d = await getTrip(org.id, id);
  if (!d) notFound();
  const t = d.trip;
  if (t.status !== 'planned' && t.status !== 'dispatched') notFound();
  const [vehicles, warehouses] = await Promise.all([vehicleList(org.id), warehouseOptions(org.id)]);
  if (!vehicles.some((v) => v.id === t.vehicle_id)) {
    const all = await vehicleList(org.id, { archived: true });
    const v = all.find((x) => x.id === t.vehicle_id);
    if (v) vehicles.unshift(v);
  }
  return (
    <>
      <PageHeader title={`Edit ${t.number}`} />
      <TripEditor
        vehicles={vehicles}
        warehouses={warehouses}
        showCost={can(role, 'stock.viewCost')}
        initial={{
          id,
          status: t.status,
          tripDate: t.trip_date,
          vehicleId: t.vehicle_id,
          driverName: t.driver_name ?? '',
          driverPhone: t.driver_phone ?? '',
          warehouseId: t.warehouse_id ?? '',
          route: t.route ?? '',
          notes: t.notes ?? '',
          stops: d.stops.map((s) => ({
            id: s.invoice_id,
            number: s.invoice_number,
            doc_date: s.doc_date,
            party_name: s.party_name,
            city: s.party_address,
            grand_total: s.grand_total,
            liters: s.liters,
            kg: s.kg,
          })),
          expenses: d.expenses.map((e) => ({
            category: e.category as TripExpenseCategory,
            description: e.description ?? '',
            liters: e.liters ? String(e.liters) : '',
            amount: String(e.amount),
          })),
        }}
      />
    </>
  );
}

export async function TripDetailPage({ orgSlug, id }: { orgSlug: string; id: string }) {
  if (!isUuid(id)) notFound();
  const { org, role } = await requireOrg(orgSlug);
  const d = await getTrip(org.id, id);
  if (!d) notFound();
  const fmt = fmtOf(org);
  const t = d.trip;
  const canWrite = can(role, 'vehicles.write');
  const showCost = can(role, 'stock.viewCost');
  const load = tripLoad(
    d.stops.map((x) => ({ liters: x.liters ?? 0, kg: x.kg ?? 0 })),
    { liters: t.capacity_liters, kg: t.capacity_kg },
  );
  const expensesTotal = sum(d.expenses.map((e) => dec(e.amount)));
  return (
    <>
      <PageHeader
        title={t.number}
        description={`${t.registration_no} · ${fmt.date(t.trip_date)}`}
        actions={<TripStatusBadge status={t.status} />}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        <TripActions
          id={id}
          number={t.number}
          status={t.status}
          odometerStart={t.odometer_start}
          canWrite={canWrite}
          showCost={showCost}
          expenses={d.expenses}
        />
        <OwnerDeleteButton kind="trip" id={id} label={t.number} redirectTo="logistics/trips" />
      </div>
      <p className="mb-4 hidden text-lg font-semibold print:block">
        {org.name} · Trip sheet {t.number}
      </p>
      <div className="grid gap-6">
        <Card>
          <CardContent className="grid gap-4 pt-0 text-sm sm:grid-cols-4">
            <div>
              <div className="text-muted-foreground">Vehicle</div>
              <div className="font-mono font-medium">{t.registration_no}</div>
              <div className="text-xs text-muted-foreground">
                {VEHICLE_TYPE_LABELS[t.vehicle_type as VehicleType]}
                {t.capacity_liters ? ` · ${fmt.qty(t.capacity_liters, 'L')}` : ''}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Driver</div>
              <div>{t.driver_name ?? '—'}</div>
              {t.driver_phone && (
                <div className="text-xs text-muted-foreground">{t.driver_phone}</div>
              )}
            </div>
            <div>
              <div className="text-muted-foreground">Load</div>
              <div
                className={cn('tabular-nums', load.overCapacity && 'font-medium text-destructive')}
              >
                {[
                  load.liters.gt(0) ? fmt.qty(load.liters, 'L') : null,
                  load.kg.gt(0) ? fmt.qty(load.kg, 'kg') : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || '—'}
                {load.litersPct && ` (${load.litersPct.toString()}%)`}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Odometer</div>
              <div className="tabular-nums">
                {t.odometer_start ?? '—'} → {t.odometer_end ?? '—'}
                {t.distance_km !== null && ` (${fmt.qty(t.distance_km, 'km')})`}
              </div>
            </div>
            {t.warehouse_name && (
              <div>
                <div className="text-muted-foreground">Loading from</div>
                <div>{t.warehouse_name}</div>
              </div>
            )}
            {t.route && (
              <div className="sm:col-span-3">
                <div className="text-muted-foreground">Route</div>
                <div>{t.route}</div>
              </div>
            )}
            {t.notes && (
              <div className="sm:col-span-4">
                <div className="text-muted-foreground">Notes</div>
                <p className="whitespace-pre-wrap">{t.notes}</p>
              </div>
            )}
            {t.status === 'cancelled' && (
              <div className="sm:col-span-4">
                <div className="text-muted-foreground">Cancelled</div>
                <div>{t.cancel_reason}</div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              Deliveries ({t.delivered}/{t.stops} delivered)
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto px-0 sm:px-6">
            <table className="w-full text-sm" aria-label="Deliveries">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-2 py-2 font-medium">#</th>
                  <th className="px-2 py-2 font-medium">Invoice</th>
                  <th className="px-2 py-2 font-medium">Customer</th>
                  <th className="px-2 py-2 text-right font-medium">Load</th>
                  <th className="px-2 py-2 text-right font-medium">Amount</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="hidden px-2 py-2 font-medium print:table-cell">
                    Received by / sign
                  </th>
                  {canWrite && t.status === 'dispatched' && (
                    <th className="px-2 py-2 print:hidden">
                      <span className="sr-only">Record delivery</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {d.stops.map((s) => (
                  <tr key={s.id} className="border-b align-top last:border-0">
                    <td className="px-2 py-2 tabular-nums">{s.stop_no}</td>
                    <td className="px-2 py-2">
                      <Link
                        className="font-mono text-primary hover:underline"
                        href={`/${org.slug}/sales/${s.invoice_id}`}
                      >
                        {s.invoice_number}
                      </Link>
                    </td>
                    <td className="px-2 py-2">
                      {s.party_name}
                      {(s.party_address ?? s.party_phone) && (
                        <div className="text-xs text-muted-foreground">
                          {[s.party_address, s.party_phone].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {[s.liters ? fmt.qty(s.liters, 'L') : null, s.kg ? fmt.qty(s.kg, 'kg') : null]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {fmt.amount(s.grand_total)}
                    </td>
                    <td className="px-2 py-2">
                      <DeliveryBadge status={s.delivery_status} />
                      {(s.received_by ?? s.note) && (
                        <div className="text-xs text-muted-foreground">
                          {[s.received_by, s.note].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="hidden px-2 py-2 print:table-cell">
                      <span className="inline-block w-40 border-b" />
                    </td>
                    {canWrite && t.status === 'dispatched' && (
                      <td className="px-2 py-2 print:hidden">
                        <DeliveryButtons
                          tripId={id}
                          invoiceId={s.invoice_id}
                          number={s.invoice_number ?? ''}
                        />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t font-medium">
                  <td className="px-2 py-2" colSpan={4}>
                    Total
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {fmt.money(t.invoice_value)}
                  </td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            </table>
          </CardContent>
        </Card>

        {showCost && (
          <Card className="print:hidden" aria-label="Trip expenses">
            <CardHeader>
              <CardTitle>Expenses</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {d.expenses.length === 0 ? (
                <p className="text-muted-foreground">No expenses recorded.</p>
              ) : (
                <ul className="grid gap-1">
                  {d.expenses.map((e) => (
                    <li key={e.id} className="flex justify-between gap-2">
                      <span>
                        {TRIP_EXPENSE_LABELS[e.category as TripExpenseCategory]}
                        {e.description ? ` · ${e.description}` : ''}
                        {e.liters ? ` · ${fmt.qty(e.liters, 'L')}` : ''}
                      </span>
                      <span className="tabular-nums">{fmt.amount(e.amount)}</span>
                    </li>
                  ))}
                  <li className="flex justify-between gap-2 border-t pt-1 font-semibold">
                    <span>Total</span>
                    <span className="tabular-nums">{fmt.money(expensesTotal)}</span>
                  </li>
                  {load.liters.gt(0) && (
                    <li className="flex justify-between gap-2 text-muted-foreground">
                      <span>Per litre delivered</span>
                      <span className="tabular-nums">
                        {fmt.amount(expensesTotal.div(load.liters).toDecimalPlaces(4))}
                      </span>
                    </li>
                  )}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
        <div className="hidden grid-cols-2 gap-16 pt-12 text-sm print:grid">
          <div className="border-t pt-1">Driver signature</div>
          <div className="border-t pt-1">Dispatched by</div>
        </div>
      </div>
    </>
  );
}
