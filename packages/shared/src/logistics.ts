import { dec, sum, type DecimalInput, type DecimalValue } from './money';

/** MUST match the vehicles.vehicle_type check constraint. */
export const VEHICLE_TYPES = ['tanker', 'truck', 'pickup', 'van', 'bike', 'other'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];
export const VEHICLE_TYPE_LABELS: Readonly<Record<VehicleType, string>> = {
  tanker: 'Tanker',
  truck: 'Truck',
  pickup: 'Pickup',
  van: 'Van',
  bike: 'Motorbike',
  other: 'Other',
};

export const VEHICLE_OWNERSHIP = ['own', 'hired'] as const;
export type VehicleOwnership = (typeof VEHICLE_OWNERSHIP)[number];

/** MUST match `public.trip_status`. */
export const TRIP_STATUSES = ['planned', 'dispatched', 'completed', 'cancelled'] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];
export const TRIP_STATUS_LABELS: Readonly<Record<TripStatus, string>> = {
  planned: 'Planned',
  dispatched: 'On the road',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/** MUST match `public.delivery_status`. */
export const DELIVERY_STATUSES = ['pending', 'delivered', 'failed'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
export const DELIVERY_STATUS_LABELS: Readonly<Record<DeliveryStatus, string>> = {
  pending: 'Pending',
  delivered: 'Delivered',
  failed: 'Not delivered',
};

/** MUST match the trip_expenses.category check constraint. */
export const TRIP_EXPENSE_CATEGORIES = [
  'fuel',
  'toll',
  'driver',
  'loading',
  'repair',
  'other',
] as const;
export type TripExpenseCategory = (typeof TRIP_EXPENSE_CATEGORIES)[number];
export const TRIP_EXPENSE_LABELS: Readonly<Record<TripExpenseCategory, string>> = {
  fuel: 'Fuel',
  toll: 'Toll / parking',
  driver: 'Driver allowance',
  loading: 'Loading / unloading',
  repair: 'Repair',
  other: 'Other',
};

export interface TripLoad {
  liters: DecimalValue;
  kg: DecimalValue;
  /** Share of the vehicle's capacity in % (null when the vehicle has no capacity set). */
  litersPct: DecimalValue | null;
  kgPct: DecimalValue | null;
  overCapacity: boolean;
}

/**
 * Load of a trip from its invoices (each already measured in litres and kg by
 * `public.invoice_load`) against the vehicle's capacity. Percentages to 1 dp.
 */
export function tripLoad(
  stops: readonly { liters: DecimalInput; kg: DecimalInput }[],
  capacity: { liters?: DecimalInput | null; kg?: DecimalInput | null },
): TripLoad {
  const liters = sum(stops.map((s) => dec(s.liters)));
  const kg = sum(stops.map((s) => dec(s.kg)));
  const pct = (v: DecimalValue, cap: DecimalInput | null | undefined) =>
    cap !== null && cap !== undefined && dec(cap).gt(0)
      ? v.div(cap).times(100).toDecimalPlaces(1)
      : null;
  const over = (v: DecimalValue, cap: DecimalInput | null | undefined) =>
    cap !== null && cap !== undefined && dec(cap).gt(0) && v.gt(cap);
  const litersPct = pct(liters, capacity.liters);
  const kgPct = pct(kg, capacity.kg);
  return {
    liters,
    kg,
    litersPct,
    kgPct,
    overCapacity: over(liters, capacity.liters) || over(kg, capacity.kg),
  };
}
