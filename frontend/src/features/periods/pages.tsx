import { Download, Lock } from 'lucide-react';
import { can } from '@erp/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/shared/page-header';
import { requireOrg } from '@/lib/auth';
import { orgFormat } from '@/lib/format';
import { createClient } from '@/lib/supabase/server';
import { PeriodActions } from './components/period-actions';

/** period_overview row; generated RPC types mark every column non-null, these can be null. */
interface OverviewRow {
  period_month: string;
  status: string;
  figures: unknown;
  snapshot: unknown;
  closed_at: string | null;
  closed_by_name: string | null;
  reopened_at: string | null;
  reopened_by_name: string | null;
  reopen_reason: string | null;
  notes: string | null;
  can_close: boolean;
}

interface Figures {
  sales: number;
  purchases: number;
  salesTax: number;
  purchaseTax: number;
  received: number;
  paid: number;
  documents: number;
  drafts: number;
  stockValue: number;
}

const KEYS = ['sales', 'purchases', 'salesTax', 'purchaseTax', 'received', 'paid'] as const;

export async function PeriodsPage({ orgSlug }: { orgSlug: string }) {
  const { org, role } = await requireOrg(orgSlug);
  const supabase = await createClient();
  const res = await supabase.rpc('period_overview', { p_org_id: org.id, p_months: 36 });
  if (res.error) throw new Error(res.error.message);
  const data: OverviewRow[] = res.data;
  const fmt = orgFormat({
    currencyCode: org.currency_code,
    locale: org.locale,
    timezone: org.timezone,
  });
  const monthFmt = new Intl.DateTimeFormat(org.locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const manage = can(role, 'settings.manage');

  return (
    <>
      <PageHeader
        title="Monthly records"
        description="Close a month after filing its returns so nothing dated in it can change. Each month can be downloaded as an Excel pack."
      />
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[60rem] text-sm" aria-label="Months">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-muted-foreground">
              <th className="px-3 py-2 font-medium">Month</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 text-right font-medium">Sales</th>
              <th className="px-3 py-2 text-right font-medium">Purchases</th>
              <th className="px-3 py-2 text-right font-medium">Tax on sales</th>
              <th className="px-3 py-2 text-right font-medium">Tax on purchases</th>
              <th className="px-3 py-2 text-right font-medium">Received</th>
              <th className="px-3 py-2 text-right font-medium">Paid</th>
              <th className="px-3 py-2 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((p) => {
              const live = p.figures as Figures;
              const snap = (p.snapshot ?? null) as Figures | null;
              const closed = p.status === 'closed';
              const changed = closed && snap !== null && KEYS.some((k) => snap[k] !== live[k]);
              const label = monthFmt.format(new Date(`${p.period_month}T00:00:00Z`));
              return (
                <tr key={p.period_month} className="border-b align-top last:border-0">
                  <td className="px-3 py-2">
                    <div className="font-medium">{label}</div>
                    <div className="text-xs text-muted-foreground">
                      {live.documents} documents
                      {live.drafts > 0 ? ` · ${String(live.drafts)} drafts` : ''}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {closed ? (
                      <>
                        <Badge variant="secondary">
                          <Lock className="size-3" aria-hidden /> Closed
                        </Badge>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {p.closed_by_name} · {fmt.date(p.closed_at?.slice(0, 10) ?? null)}
                        </div>
                        {p.notes && <div className="text-xs text-muted-foreground">{p.notes}</div>}
                        {changed && (
                          <div className="text-xs text-destructive">
                            Figures differ from the closing snapshot
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <Badge variant="outline">Open</Badge>
                        {p.reopened_at && (
                          <div className="mt-1 text-xs text-muted-foreground">
                            Reopened by {p.reopened_by_name ?? 'a former member'} ·{' '}
                            {p.reopen_reason}
                          </div>
                        )}
                      </>
                    )}
                  </td>
                  {KEYS.map((k) => (
                    <td key={k} className="px-3 py-2 text-right tabular-nums">
                      {live[k] ? fmt.amount(live[k]) : ''}
                    </td>
                  ))}
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        aria-label={`Download ${label} records`}
                      >
                        <a href={`/api/periods/pack?org=${org.id}&month=${p.period_month}`}>
                          <Download /> Excel
                        </a>
                      </Button>
                      {manage && (
                        <PeriodActions
                          month={p.period_month}
                          label={label}
                          status={closed ? 'closed' : 'open'}
                          canClose={p.can_close}
                          drafts={live.drafts}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Figures exclude drafts and tax withheld; returns are netted in the month they are dated. A
        month can be closed once it has ended.
      </p>
    </>
  );
}
