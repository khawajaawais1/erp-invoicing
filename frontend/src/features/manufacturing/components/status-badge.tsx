import { PRODUCTION_STATUS_LABELS, type ProductionStatus } from '@erp/shared';
import { Badge } from '@/components/ui/badge';

const VARIANT: Record<ProductionStatus, 'outline' | 'success' | 'destructive'> = {
  draft: 'outline',
  completed: 'success',
  reversed: 'destructive',
};

export function ProductionStatusBadge({ status }: { status: ProductionStatus }) {
  return <Badge variant={VARIANT[status]}>{PRODUCTION_STATUS_LABELS[status]}</Badge>;
}
