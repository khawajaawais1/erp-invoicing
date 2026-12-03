import {
  DELIVERY_STATUS_LABELS,
  TRIP_STATUS_LABELS,
  type DeliveryStatus,
  type TripStatus,
} from '@erp/shared';
import { Badge } from '@/components/ui/badge';

const TRIP: Record<TripStatus, 'outline' | 'warning' | 'success' | 'destructive'> = {
  planned: 'outline',
  dispatched: 'warning',
  completed: 'success',
  cancelled: 'destructive',
};
const DELIVERY: Record<DeliveryStatus, 'outline' | 'success' | 'destructive'> = {
  pending: 'outline',
  delivered: 'success',
  failed: 'destructive',
};

export function TripStatusBadge({ status }: { status: TripStatus }) {
  return <Badge variant={TRIP[status]}>{TRIP_STATUS_LABELS[status]}</Badge>;
}

export function DeliveryBadge({ status }: { status: DeliveryStatus }) {
  return <Badge variant={DELIVERY[status]}>{DELIVERY_STATUS_LABELS[status]}</Badge>;
}
