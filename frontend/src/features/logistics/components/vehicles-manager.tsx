'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, Pencil, Plus, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { VEHICLE_TYPE_LABELS, VEHICLE_TYPES, type VehicleType } from '@erp/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/shared/empty-state';
import { FormField } from '@/components/shared/form-field';
import { useOrg, useOrgFormat } from '@/components/shared/org-context';
import { OwnerDeleteButton } from '@/components/shared/owner-delete-button';
import { saveVehicle, setVehicleArchived } from '../actions';

export interface VehicleItem {
  id: string;
  registration_no: string;
  name: string | null;
  vehicle_type: string;
  ownership: string;
  owner_name: string | null;
  capacity_liters: number | null;
  capacity_kg: number | null;
  compartments: number | null;
  driver_name: string | null;
  driver_phone: string | null;
  notes: string | null;
  archived_at: string | null;
  trips_completed: number | null;
  trips_open: number | null;
  last_trip_date: string | null;
}

type Form = Record<
  | 'registrationNo'
  | 'name'
  | 'vehicleType'
  | 'ownership'
  | 'ownerName'
  | 'capacityLiters'
  | 'capacityKg'
  | 'compartments'
  | 'driverName'
  | 'driverPhone'
  | 'notes',
  string
>;

const toForm = (v?: VehicleItem): Form => ({
  registrationNo: v?.registration_no ?? '',
  name: v?.name ?? '',
  vehicleType: v?.vehicle_type ?? 'truck',
  ownership: v?.ownership ?? 'own',
  ownerName: v?.owner_name ?? '',
  capacityLiters: v?.capacity_liters ? String(v.capacity_liters) : '',
  capacityKg: v?.capacity_kg ? String(v.capacity_kg) : '',
  compartments: v?.compartments ? String(v.compartments) : '',
  driverName: v?.driver_name ?? '',
  driverPhone: v?.driver_phone ?? '',
  notes: v?.notes ?? '',
});

const typeLabel = (t: string) =>
  (VEHICLE_TYPE_LABELS as Readonly<Record<string, string | undefined>>)[t] ?? t;

export function VehiclesManager({
  vehicles,
  canWrite,
  showArchived,
}: {
  vehicles: VehicleItem[];
  canWrite: boolean;
  showArchived: boolean;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const router = useRouter();
  const [editing, setEditing] = React.useState<VehicleItem | 'new' | null>(null);
  const [form, setForm] = React.useState<Form>(toForm());
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();

  const open = (v: VehicleItem | 'new') => {
    setEditing(v);
    setForm(toForm(v === 'new' ? undefined : v));
    setErrors({});
    setFormError(null);
  };
  const set = (k: keyof Form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };
  const err = (k: string) => errors[k]?.[0];

  const save = () => {
    start(async () => {
      const res = await saveVehicle({
        organizationId: org.id,
        ...(editing && editing !== 'new' && { id: editing.id }),
        ...form,
        vehicleType: form.vehicleType as VehicleType,
        ownership: form.ownership as 'own' | 'hired',
      });
      if (!res.ok) {
        setErrors(res.error.fieldErrors ?? {});
        setFormError(res.error.fieldErrors ? null : res.error.message);
        return;
      }
      toast.success('Vehicle saved');
      setEditing(null);
      router.refresh();
    });
  };

  const archive = (v: VehicleItem) => {
    start(async () => {
      const res = await setVehicleArchived({
        organizationId: org.id,
        id: v.id,
        archived: !v.archived_at,
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(v.archived_at ? 'Vehicle restored' : 'Vehicle archived');
      router.refresh();
    });
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          className="text-sm text-primary hover:underline"
          href={`/${org.slug}/logistics/vehicles${showArchived ? '' : '?archived=1'}`}
        >
          {showArchived ? 'Show active vehicles' : 'Show archived vehicles'}
        </Link>
        {canWrite && !showArchived && (
          <Button
            onClick={() => {
              open('new');
            }}
          >
            <Plus /> Add vehicle
          </Button>
        )}
      </div>

      {vehicles.length === 0 ? (
        <EmptyState
          icon={Truck}
          title={showArchived ? 'No archived vehicles' : 'No vehicles yet'}
          description="Add your tankers, trucks and pickups (own or hired) to plan delivery trips."
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto px-0 sm:px-6">
            <table className="w-full text-sm" aria-label="Vehicles">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-2 py-2 font-medium">Registration</th>
                  <th className="px-2 py-2 font-medium">Type</th>
                  <th className="px-2 py-2 text-right font-medium">Capacity</th>
                  <th className="px-2 py-2 font-medium">Driver</th>
                  <th className="px-2 py-2 text-right font-medium">Trips</th>
                  <th className="px-2 py-2 font-medium">Last trip</th>
                  {canWrite && (
                    <th className="px-2 py-2">
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr key={v.id} className="border-b last:border-0">
                    <td className="px-2 py-2">
                      <Link
                        className="font-mono font-medium text-primary hover:underline"
                        href={`/${org.slug}/logistics/trips?vehicle=${v.id}`}
                      >
                        {v.registration_no}
                      </Link>
                      {v.name && <div className="text-xs text-muted-foreground">{v.name}</div>}
                    </td>
                    <td className="px-2 py-2">
                      <span className="inline-flex flex-wrap items-center gap-1">
                        {typeLabel(v.vehicle_type)}
                        {v.ownership === 'hired' && (
                          <Badge variant="secondary">
                            Hired{v.owner_name ? ` · ${v.owner_name}` : ''}
                          </Badge>
                        )}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {[
                        v.capacity_liters ? fmt.qty(v.capacity_liters, 'L') : null,
                        v.capacity_kg ? fmt.qty(v.capacity_kg, 'kg') : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                    <td className="px-2 py-2">
                      {v.driver_name ?? '—'}
                      {v.driver_phone && (
                        <div className="text-xs text-muted-foreground">{v.driver_phone}</div>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {v.trips_completed ?? 0}
                      {(v.trips_open ?? 0) > 0 && (
                        <span className="text-xs text-muted-foreground">
                          {' '}
                          (+{v.trips_open} open)
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-muted-foreground">
                      {fmt.date(v.last_trip_date)}
                    </td>
                    {canWrite && (
                      <td className="px-2 py-2">
                        <span className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit ${v.registration_no}`}
                            onClick={() => {
                              open(v);
                            }}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={pending}
                            aria-label={`${v.archived_at ? 'Restore' : 'Archive'} ${v.registration_no}`}
                            onClick={() => {
                              archive(v);
                            }}
                          >
                            {v.archived_at ? <ArchiveRestore /> : <Archive />}
                          </Button>
                          <OwnerDeleteButton
                            kind="vehicle"
                            id={v.id}
                            label={v.registration_no}
                            compact
                          />
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Dialog
        open={editing !== null}
        onOpenChange={(o) => {
          if (!o) setEditing(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'Add vehicle' : 'Edit vehicle'}</DialogTitle>
            <DialogDescription>
              Capacity is used to warn when a trip is loaded above what the vehicle carries.
            </DialogDescription>
          </DialogHeader>
          {formError && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="vh-reg" label="Registration no." required error={err('registrationNo')}>
              <Input id="vh-reg" value={form.registrationNo} onChange={set('registrationNo')} />
            </FormField>
            <FormField id="vh-name" label="Nickname" error={err('name')}>
              <Input
                id="vh-name"
                placeholder="e.g. Big tanker"
                value={form.name}
                onChange={set('name')}
              />
            </FormField>
            <FormField id="vh-type" label="Type" required>
              <NativeSelect id="vh-type" value={form.vehicleType} onChange={set('vehicleType')}>
                {VEHICLE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {VEHICLE_TYPE_LABELS[t]}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="vh-own" label="Ownership" required>
              <NativeSelect id="vh-own" value={form.ownership} onChange={set('ownership')}>
                <option value="own">Own</option>
                <option value="hired">Hired</option>
              </NativeSelect>
            </FormField>
            {form.ownership === 'hired' && (
              <FormField
                id="vh-owner"
                label="Transporter"
                className="sm:col-span-2"
                error={err('ownerName')}
              >
                <Input id="vh-owner" value={form.ownerName} onChange={set('ownerName')} />
              </FormField>
            )}
            <FormField id="vh-cap-l" label="Capacity (litres)" error={err('capacityLiters')}>
              <Input
                id="vh-cap-l"
                inputMode="decimal"
                className="text-right"
                value={form.capacityLiters}
                onChange={set('capacityLiters')}
              />
            </FormField>
            <FormField id="vh-cap-kg" label="Capacity (kg)" error={err('capacityKg')}>
              <Input
                id="vh-cap-kg"
                inputMode="decimal"
                className="text-right"
                value={form.capacityKg}
                onChange={set('capacityKg')}
              />
            </FormField>
            <FormField id="vh-comp" label="Compartments" error={err('compartments')}>
              <Input
                id="vh-comp"
                inputMode="numeric"
                className="text-right"
                value={form.compartments}
                onChange={set('compartments')}
              />
            </FormField>
            <div />
            <FormField id="vh-driver" label="Usual driver" error={err('driverName')}>
              <Input id="vh-driver" value={form.driverName} onChange={set('driverName')} />
            </FormField>
            <FormField id="vh-phone" label="Driver phone" error={err('driverPhone')}>
              <Input
                id="vh-phone"
                type="tel"
                value={form.driverPhone}
                onChange={set('driverPhone')}
              />
            </FormField>
            <FormField id="vh-notes" label="Notes" className="sm:col-span-2">
              <Textarea id="vh-notes" rows={2} value={form.notes} onChange={set('notes')} />
            </FormField>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                setEditing(null);
              }}
            >
              Cancel
            </Button>
            <Button disabled={pending} onClick={save}>
              {pending ? 'Saving…' : 'Save vehicle'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
