'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  appError,
  cancelTripSchema,
  completeTripSchema,
  deliverySchema,
  dispatchTripSchema,
  fromPostgresError,
  tripExpensesSchema,
  tripSchema,
  vehicleSchema,
} from '@erp/shared';
import { decimalRow } from '@/lib/db';
import { ActionError, orgAction, unwrap } from '@/lib/safe-action';
import { deliverableInvoices } from './queries';

function revalidate() {
  revalidatePath('/[orgSlug]/logistics', 'layout');
  revalidatePath('/[orgSlug]/reports', 'layout');
}

/** RPC messages are written for users; keep them and map the code. */
function rpcError(e: { code?: string; message?: string }): ActionError {
  const mapped = fromPostgresError(e);
  return new ActionError(
    mapped.code === 'INTERNAL' ? mapped : { ...mapped, message: e.message ?? mapped.message },
  );
}

export const saveVehicle = orgAction(
  { name: 'vehicles.save', capability: 'vehicles.write' },
  vehicleSchema,
  async (d, { supabase }) => {
    const row = {
      registration_no: d.registrationNo,
      name: d.name ?? null,
      vehicle_type: d.vehicleType,
      ownership: d.ownership,
      owner_name: d.ownership === 'hired' ? (d.ownerName ?? null) : null,
      capacity_liters: d.capacityLiters ?? null,
      capacity_kg: d.capacityKg ?? null,
      compartments: d.compartments ?? null,
      driver_name: d.driverName ?? null,
      driver_phone: d.driverPhone ?? null,
      notes: d.notes ?? null,
    };
    const q = supabase.from('vehicles');
    const res = d.id
      ? await q
          .update(decimalRow(row))
          .eq('id', d.id)
          .eq('organization_id', d.organizationId)
          .select('id')
      : await q.insert(decimalRow({ ...row, organization_id: d.organizationId })).select('id');
    if (res.error?.code === '23505')
      throw new ActionError({
        ...appError('CONFLICT', 'A vehicle with this registration number already exists.'),
        fieldErrors: { registrationNo: ['Already in use'] },
      });
    const rows = unwrap(res);
    if (rows.length === 0)
      throw new ActionError(appError('FORBIDDEN', 'You cannot edit this vehicle.'));
    revalidate();
    return { id: rows[0]?.id ?? '' };
  },
);

export const setVehicleArchived = orgAction(
  { name: 'vehicles.archive', capability: 'vehicles.write' },
  z.object({ organizationId: z.uuid(), id: z.uuid(), archived: z.boolean() }),
  async ({ organizationId, id, archived }, { supabase }) => {
    unwrap(
      await supabase
        .from('vehicles')
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq('id', id)
        .eq('organization_id', organizationId)
        .select('id'),
    );
    revalidate();
    return { ok: true as const };
  },
);

export const searchDeliverable = orgAction(
  { name: 'trips.searchInvoices' },
  z.object({ organizationId: z.uuid(), q: z.string().max(100).optional() }),
  async ({ organizationId, q }) => deliverableInvoices(organizationId, q),
);

export const saveTrip = orgAction(
  { name: 'trips.save', capability: 'vehicles.write' },
  tripSchema,
  async (d, { supabase }) => {
    const { data, error } = await supabase.rpc('save_trip', { p: d });
    if (error) throw rpcError(error);
    revalidate();
    return { id: data.id, number: data.number };
  },
);

export const saveTripExpenses = orgAction(
  { name: 'trips.expenses', capability: 'vehicles.write' },
  tripExpensesSchema,
  async ({ id, expenses }, { supabase }) => {
    const { error } = await supabase.rpc('save_trip_expenses', {
      p_trip_id: id,
      p_expenses: expenses,
    });
    if (error) throw rpcError(error);
    revalidate();
    return { ok: true as const };
  },
);

export const dispatchTrip = orgAction(
  { name: 'trips.dispatch', capability: 'vehicles.write' },
  dispatchTripSchema,
  async ({ id, odometerStart }, { supabase }) => {
    const { error } = await supabase.rpc('dispatch_trip', {
      p_trip_id: id,
      ...(odometerStart && { p_odometer_start: Number(odometerStart) }),
    });
    if (error) throw rpcError(error);
    revalidate();
    return { ok: true as const };
  },
);

export const recordDelivery = orgAction(
  { name: 'trips.delivery', capability: 'vehicles.write' },
  deliverySchema,
  async ({ tripId, invoiceId, status, receivedBy, note }, { supabase }) => {
    const { error } = await supabase.rpc('record_delivery', {
      p_trip_id: tripId,
      p_invoice_id: invoiceId,
      p_status: status,
      ...(receivedBy && { p_received_by: receivedBy }),
      ...(note && { p_note: note }),
    });
    if (error) throw rpcError(error);
    revalidate();
    return { ok: true as const };
  },
);

export const completeTrip = orgAction(
  { name: 'trips.complete', capability: 'vehicles.write' },
  completeTripSchema,
  async ({ id, odometerEnd }, { supabase }) => {
    const { error } = await supabase.rpc('complete_trip', {
      p_trip_id: id,
      ...(odometerEnd && { p_odometer_end: Number(odometerEnd) }),
    });
    if (error) throw rpcError(error);
    revalidate();
    return { ok: true as const };
  },
);

export const cancelTrip = orgAction(
  { name: 'trips.cancel', capability: 'vehicles.write' },
  cancelTripSchema,
  async ({ id, reason }, { supabase }) => {
    const { error } = await supabase.rpc('cancel_trip', { p_trip_id: id, p_reason: reason });
    if (error) throw rpcError(error);
    revalidate();
    return { ok: true as const };
  },
);
