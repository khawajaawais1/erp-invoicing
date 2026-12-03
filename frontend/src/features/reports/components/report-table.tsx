import Link from 'next/link';
import type { OrgFormat } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Col, ReportResult } from '../queries';

const RIGHT = new Set(['money', 'qty', 'pct', 'int']);

export function cellText(
  c: Col,
  v: string | number | boolean | null | undefined,
  fmt: OrgFormat,
): string {
  if (v === null || v === undefined || v === '')
    return c.kind === 'money' || c.kind === 'qty' ? '' : '—';
  switch (c.kind) {
    case 'money':
      return fmt.amount(Number(v));
    case 'qty':
      return new Intl.NumberFormat('en-PK', { maximumFractionDigits: 3 }).format(Number(v));
    case 'pct':
      return `${new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 }).format(Number(v))}%`;
    case 'int':
      return String(v);
    case 'date':
      return fmt.date(String(v));
    default:
      return String(v);
  }
}

/** Server-rendered report table with a totals row. Cost columns drop out for roles that can't see cost. */
export function ReportTable({
  report,
  fmt,
  showCost,
}: {
  report: ReportResult;
  fmt: OrgFormat;
  showCost: boolean;
}) {
  const cols = report.columns.filter((c) => showCost || !c.cost);
  const totals = Object.fromEntries(
    cols
      .filter((c) => c.total)
      .map((c) => [c.key, report.rows.reduce((s, r) => s + Number(r[c.key] ?? 0), 0)]),
  );
  return (
    <div
      className="overflow-x-auto rounded-lg border print:overflow-visible print:border-0"
      role="region"
      aria-label={`${report.title} (scrolls sideways)`}
      tabIndex={0}
    >
      <table className="w-full text-sm print:text-xs" aria-label={report.title}>
        <thead>
          <tr className="border-b bg-muted/40 text-left text-muted-foreground">
            {cols.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cn(
                  'px-3 py-2 font-medium whitespace-nowrap',
                  RIGHT.has(c.kind) && 'text-right',
                )}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.rows.length === 0 && (
            <tr>
              <td colSpan={cols.length} className="px-3 py-10 text-center text-muted-foreground">
                Nothing for this period.
              </td>
            </tr>
          )}
          {report.rows.map((r, i) => {
            const href = report.href?.(r);
            return (
              <tr
                key={`${String(r.key ?? r.product_id ?? r.payment_id ?? '')}-${String(i)}`}
                className="break-inside-avoid border-b last:border-0"
              >
                {cols.map((c, ci) => {
                  const text = cellText(c, r[c.key], fmt);
                  const neg = (c.kind === 'money' || c.kind === 'qty') && Number(r[c.key]) < 0;
                  return (
                    <td
                      key={c.key}
                      className={cn(
                        'px-3 py-2',
                        RIGHT.has(c.kind) && 'text-right whitespace-nowrap tabular-nums',
                        c.kind === 'mono' && 'font-mono text-xs whitespace-nowrap',
                        c.kind === 'date' && 'whitespace-nowrap',
                        neg && 'text-destructive',
                      )}
                    >
                      {ci === 0 && href ? (
                        <Link
                          href={href}
                          className="text-primary hover:underline print:text-foreground print:no-underline"
                        >
                          {text}
                        </Link>
                      ) : (
                        text
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
        {report.rows.length > 0 && cols.some((c) => c.total) && (
          <tfoot>
            <tr className="border-t bg-muted/40 font-medium">
              {cols.map((c, i) => (
                <td
                  key={c.key}
                  className={cn(
                    'px-3 py-2',
                    RIGHT.has(c.kind) && 'text-right whitespace-nowrap tabular-nums',
                  )}
                >
                  {c.total
                    ? cellText(c, totals[c.key], fmt)
                    : i === 0
                      ? `Total (${String(report.rows.length)})`
                      : ''}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
