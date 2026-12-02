import { INVOICE_STATUS_LABELS, type InvoiceStatus } from '@erp/shared';
import { Badge } from '@/components/ui/badge';

const VARIANT: Record<
  InvoiceStatus,
  'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning'
> = {
  draft: 'outline',
  posted: 'default',
  partially_paid: 'warning',
  paid: 'success',
  cancelled: 'destructive',
  converted: 'secondary',
};

export function InvoiceStatusBadge({
  status,
  kind,
  overdue,
}: {
  status: InvoiceStatus;
  kind?: string;
  overdue?: boolean | null;
}) {
  const label =
    kind === 'quotation' && status === 'posted' ? 'Issued' : INVOICE_STATUS_LABELS[status];
  return (
    <span className="inline-flex gap-1">
      <Badge variant={VARIANT[status]}>{label}</Badge>
      {overdue && <Badge variant="warning">Overdue</Badge>}
    </span>
  );
}
