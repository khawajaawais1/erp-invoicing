'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowDown, ArrowUp, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { tripLoad } from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/shared/form-field';
import { useOrg, useOrgFormat } from '@/components/shared/org-context';
import { cn } from '@/lib/utils';
import { saveTrip, searchDeliverable } from '../actions';
import { ExpensesEditor, expensePayload, newExpense, type ExpenseLine } from './expenses-editor';

export interface StopInvoice {
  id: string;
  number: string | null;
  doc_date: string | null;
  party_name: string | null;
  city: string | null;
  grand_total: number;
  liters: number | null;
  kg: number | null;
}

export interface VehicleChoice {
  id: string;
  registration_no: string;
  vehicle_type: string;
  capacity_liters: number | null;
  capacity_kg: number | null;
  driver_name: string | null;
  driver_phone: string | null;
}

export interface TripEditorInitial {
  id?: string;
  status?: 'planned' | 'dispatched';
  tripDate: string;
  vehicleId: string;
  driverName: string;
  driverPhone: string;
  warehouseId: string;
  route: string;
  notes: string;
  stops: StopInvoice[];
  expenses: Omit<ExpenseLine, 'key'>[];
}

export function TripEditor({
  vehicles,
  warehouses,
  initial,
  showCost,
}: {
  vehicles: VehicleChoice[];
  warehouses: { id: string; name: string }[];
  initial: TripEditorInitial;
  showCost: boolean;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const router = useRouter();
  const [vehicleId, setVehicleId] = React.useState(initial.vehicleId || vehicles[0]?.id || '');
  const [tripDate, setTripDate] = React.useState(initial.tripDate);
  const [driverName, setDriverName] = React.useState(
    initial.id
      ? initial.driverName
      : (vehicles.find((v) => v.id === (initial.vehicleId || vehicles[0]?.id))?.driver_name ?? ''),
  );
  const [driverPhone, setDriverPhone] = React.useState(
    initial.id
      ? initial.driverPhone
      : (vehicles.find((v) => v.id === (initial.vehicleId || vehicles[0]?.id))?.driver_phone ?? ''),
  );
  const [warehouseId, setWarehouseId] = React.useState(initial.warehouseId);
  const [route, setRoute] = React.useState(initial.route);
  const [notes, setNotes] = React.useState(initial.notes);
  const [stops, setStops] = React.useState<StopInvoice[]>(initial.stops);
  const [expenses, setExpenses] = React.useState<ExpenseLine[]>(() =>
    initial.expenses.length
      ? initial.expenses.map((e) => ({ ...newExpense(), ...e }))
      : [newExpense('fuel')],
  );
  const [search, setSearch] = React.useState('');
  const [results, setResults] = React.useState<StopInvoice[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const locked = initial.status === 'dispatched';

  const vehicle = vehicles.find((v) => v.id === vehicleId);
  const load = tripLoad(
    stops.map((x) => ({ liters: x.liters ?? 0, kg: x.kg ?? 0 })),
    { liters: vehicle?.capacity_liters, kg: vehicle?.capacity_kg },
  );

  // Search invoices that can be loaded (debounced).
  React.useEffect(() => {
    if (locked) return;
    let cancelled = false;
    const t = setTimeout(() => {
      setSearching(true);
      void searchDeliverable({ organizationId: org.id, q: search }).then((r) => {
        if (cancelled) return;
        setSearching(false);
        if (r.ok) setResults(r.data);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [search, org.id, locked]);

  const chosen = new Set(stops.map((s) => s.id));
  const offered = results.filter((r) => !chosen.has(r.id));

  const move = (i: number, d: -1 | 1) => {
    setStops((s) => {
      const n = [...s];
      const j = i + d;
      if (j < 0 || j >= n.length) return s;
      [n[i], n[j]] = [n[j] as StopInvoice, n[i] as StopInvoice];
      return n;
    });
  };

  const pickVehicle = (id: string) => {
    const v = vehicles.find((x) => x.id === id);
    setVehicleId(id);
    if (v?.driver_name) setDriverName(v.driver_name);
    if (v?.driver_phone) setDriverPhone(v.driver_phone);
  };

  const save = () => {
    setErrors({});
    setFormError(null);
    start(async () => {
      const res = await saveTrip({
        organizationId: org.id,
        ...(initial.id && { id: initial.id }),
        tripDate,
        vehicleId,
        driverName,
        driverPhone,
        warehouseId,
        route,
        notes,
        invoiceIds: stops.map((s) => s.id),
        ...(showCost && { expenses: expensePayload(expenses) }),
      });
      if (!res.ok) {
        setErrors(res.error.fieldErrors ?? {});
        setFormError(
          res.error.fieldErrors ? 'Please fix the highlighted fields.' : res.error.message,
        );
        return;
      }
      toast.success(initial.id ? 'Trip saved' : `Trip ${res.data.number} planned`);
      router.push(`/${org.slug}/logistics/trips/${res.data.id}`);
      router.refresh();
    });
  };
  const err = (k: string) => errors[k]?.[0];

  const capacityText = (
    v: number,
    unit: string,
    cap: number | null | undefined,
    pct: { toString(): string } | null,
  ) => `${fmt.qty(v, unit)}${cap ? ` of ${fmt.qty(cap, unit)} (${pct?.toString() ?? '0'}%)` : ''}`;

  return (
    <div className="grid gap-6">
      {formError && (
        <Alert variant="destructive">
          <AlertTriangle />
          <div>{formError}</div>
        </Alert>
      )}
      <Card>
        <CardContent className="grid gap-4 pt-0 sm:grid-cols-2 lg:grid-cols-4">
          <FormField id="tr-vehicle" label="Vehicle" required error={err('vehicleId')}>
            <NativeSelect
              id="tr-vehicle"
              value={vehicleId}
              onChange={(e) => {
                pickVehicle(e.target.value);
              }}
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.registration_no}
                  {v.capacity_liters ? ` · ${fmt.qty(v.capacity_liters, 'L')}` : ''}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="tr-date" label="Trip date" required error={err('tripDate')}>
            <Input
              id="tr-date"
              type="date"
              value={tripDate}
              onChange={(e) => {
                setTripDate(e.target.value);
              }}
            />
          </FormField>
          <FormField id="tr-driver" label="Driver" error={err('driverName')}>
            <Input
              id="tr-driver"
              value={driverName}
              onChange={(e) => {
                setDriverName(e.target.value);
              }}
            />
          </FormField>
          <FormField id="tr-phone" label="Driver phone" error={err('driverPhone')}>
            <Input
              id="tr-phone"
              type="tel"
              value={driverPhone}
              onChange={(e) => {
                setDriverPhone(e.target.value);
              }}
            />
          </FormField>
          <FormField id="tr-wh" label="Loading from">
            <NativeSelect
              id="tr-wh"
              value={warehouseId}
              onChange={(e) => {
                setWarehouseId(e.target.value);
              }}
            >
              <option value="">—</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="tr-route" label="Route" className="lg:col-span-3" error={err('route')}>
            <Input
              id="tr-route"
              placeholder="e.g. Lahore → Sheikhupura → Gujranwala"
              value={route}
              onChange={(e) => {
                setRoute(e.target.value);
              }}
            />
          </FormField>
          <FormField id="tr-notes" label="Notes" className="sm:col-span-2 lg:col-span-4">
            <Textarea
              id="tr-notes"
              rows={1}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
              }}
            />
          </FormField>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>Invoices on this trip</CardTitle>
            <div
              aria-label="Trip load"
              className={cn(
                'text-sm tabular-nums',
                load.overCapacity && 'font-medium text-destructive',
              )}
            >
              {capacityText(Number(load.liters), 'L', vehicle?.capacity_liters, load.litersPct)}
              {load.kg.gt(0) &&
                ` · ${capacityText(Number(load.kg), 'kg', vehicle?.capacity_kg, load.kgPct)}`}
            </div>
          </CardHeader>
          <CardContent className="px-0 sm:px-6">
            {load.overCapacity && (
              <p role="alert" className="mb-3 px-2 text-sm text-destructive sm:px-0">
                This load is more than the vehicle&apos;s capacity.
              </p>
            )}
            {locked && (
              <p className="mb-3 px-2 text-sm text-muted-foreground sm:px-0">
                The trip is on the road, so its invoices can no longer change.
              </p>
            )}
            {err('invoiceIds') && (
              <p role="alert" className="mb-2 px-2 text-sm text-destructive sm:px-0">
                {err('invoiceIds')}
              </p>
            )}
            {stops.length === 0 ? (
              <p className="px-2 text-sm text-muted-foreground sm:px-0">
                Add the posted sales invoices this vehicle will deliver.
              </p>
            ) : (
              <ol className="divide-y text-sm" aria-label="Stops">
                {stops.map((s, i) => (
                  <li key={s.id} className="flex items-center gap-2 px-2 py-2">
                    <span className="w-6 text-muted-foreground tabular-nums">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="font-mono">{s.number}</span> · {s.party_name}
                      {s.city ? <span className="text-muted-foreground"> · {s.city}</span> : null}
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {[
                          s.liters ? fmt.qty(s.liters, 'L') : null,
                          s.kg ? fmt.qty(s.kg, 'kg') : null,
                          fmt.money(s.grand_total),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    {!locked && (
                      <span className="flex">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Move ${s.number ?? ''} up`}
                          disabled={i === 0}
                          onClick={() => {
                            move(i, -1);
                          }}
                        >
                          <ArrowUp />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Move ${s.number ?? ''} down`}
                          disabled={i === stops.length - 1}
                          onClick={() => {
                            move(i, 1);
                          }}
                        >
                          <ArrowDown />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${s.number ?? ''}`}
                          onClick={() => {
                            setStops((x) => x.filter((y) => y.id !== s.id));
                          }}
                        >
                          <Trash2 />
                        </Button>
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        {!locked && (
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Add invoices</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                  aria-label="Search invoices to load"
                  placeholder="Invoice no., customer or city…"
                  className="pl-8"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                  }}
                />
              </div>
              <ul
                className="max-h-96 divide-y overflow-y-auto text-sm"
                aria-label="Invoices ready to deliver"
              >
                {offered.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="font-mono">{r.number}</span> · {r.party_name}
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {fmt.date(r.doc_date)}
                        {r.liters ? ` · ${fmt.qty(r.liters, 'L')}` : ''}
                        {r.kg ? ` · ${fmt.qty(r.kg, 'kg')}` : ''}
                      </span>
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Add ${r.number ?? ''}`}
                      onClick={() => {
                        setStops((s) => [...s, r]);
                      }}
                    >
                      <Plus /> Add
                    </Button>
                  </li>
                ))}
                {!searching && offered.length === 0 && (
                  <li className="py-2 text-muted-foreground">
                    No posted sales invoices waiting for delivery{search ? ' match' : ''}.
                  </li>
                )}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>

      {showCost && (
        <Card>
          <CardHeader>
            <CardTitle>Trip expenses</CardTitle>
          </CardHeader>
          <CardContent>
            <ExpensesEditor lines={expenses} onChange={setExpenses} errors={errors} />
          </CardContent>
        </Card>
      )}

      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => {
            router.back();
          }}
        >
          Cancel
        </Button>
        <Button disabled={pending || !vehicleId} onClick={save}>
          {pending ? 'Saving…' : initial.id ? 'Save trip' : 'Plan trip'}
        </Button>
      </div>
    </div>
  );
}
