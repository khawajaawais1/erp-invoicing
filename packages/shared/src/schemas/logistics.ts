import { z } from 'zod';
import {
  DELIVERY_STATUSES,
  TRIP_EXPENSE_CATEGORIES,
  VEHICLE_OWNERSHIP,
  VEHICLE_TYPES,
} from '../logistics';
import { decimalString, optionalText, uuid } from './common';

const optionalUuid = z
  .union([uuid, z.literal('')])
  .optional()
  .transform((v) => v || undefined);

const optionalDecimal = (opts: { min?: number; max?: number; dp: number }) =>
  z
    .union([decimalString(opts), z.literal('')])
    .optional()
    .transform((v) => v || undefined);

export const vehicleSchema = z.object({
  organizationId: uuid,
  id: optionalUuid,
  registrationNo: z
    .string()
    .trim()
    .min(1, 'Enter the registration number')
    .max(20, 'At most 20 characters')
    .transform((v) => v.toUpperCase()),
  name: optionalText(80),
  vehicleType: z.enum(VEHICLE_TYPES),
  ownership: z.enum(VEHICLE_OWNERSHIP),
  ownerName: optionalText(120),
  capacityLiters: optionalDecimal({ min: 0.01, dp: 2 }),
  capacityKg: optionalDecimal({ min: 0.01, dp: 2 }),
  compartments: z
    .union([z.coerce.number().int().min(1).max(20), z.literal('')])
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
  driverName: optionalText(120),
  driverPhone: optionalText(30),
  notes: optionalText(1000),
});
export type VehicleInput = z.input<typeof vehicleSchema>;

export const tripExpenseSchema = z.object({
  category: z.enum(TRIP_EXPENSE_CATEGORIES),
  description: optionalText(200),
  liters: optionalDecimal({ min: 0.01, dp: 2 }),
  amount: z
    .union([decimalString({ min: 0, dp: 2 }), z.literal('')])
    .optional()
    .transform((v) => v || '0'),
});

/** Payload for public.save_trip. */
export const tripSchema = z.object({
  organizationId: uuid,
  id: optionalUuid,
  tripDate: z.iso.date(),
  vehicleId: uuid,
  driverName: optionalText(120),
  driverPhone: optionalText(30),
  warehouseId: optionalUuid,
  route: optionalText(300),
  notes: optionalText(2000),
  invoiceIds: z
    .array(uuid)
    .max(200, 'At most 200 invoices on one trip')
    .refine((ids) => new Set(ids).size === ids.length, 'An invoice is listed twice'),
  expenses: z.array(tripExpenseSchema).max(50, 'At most 50 expenses').default([]),
});
export type TripInput = z.input<typeof tripSchema>;

export const tripExpensesSchema = z.object({
  organizationId: uuid,
  id: uuid,
  expenses: z.array(tripExpenseSchema).max(50, 'At most 50 expenses'),
});

const odometer = optionalDecimal({ min: 0, max: 99_999_999, dp: 1 });

export const dispatchTripSchema = z.object({
  organizationId: uuid,
  id: uuid,
  odometerStart: odometer,
});

export const completeTripSchema = z.object({
  organizationId: uuid,
  id: uuid,
  odometerEnd: odometer,
});

export const cancelTripSchema = z.object({
  organizationId: uuid,
  id: uuid,
  reason: z.string().trim().min(3, 'Enter a reason').max(500),
});

export const deliverySchema = z
  .object({
    organizationId: uuid,
    tripId: uuid,
    invoiceId: uuid,
    status: z.enum(DELIVERY_STATUSES),
    receivedBy: optionalText(120),
    note: optionalText(300),
  })
  .refine((d) => d.status !== 'failed' || !!d.note, {
    path: ['note'],
    error: 'Say why the delivery failed',
  });
