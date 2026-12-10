import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Plus } from 'lucide-react';
import { can, PAYMENT_METHOD_LABELS, type PaymentDirection } from '@erp/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/shared/page-header';
import { requireOrg } from '@/lib/auth';
import { orgFormat } from '@/lib/format';
import { param, uuidParam, type SearchParams } from '@/lib/list';
import { createClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';
import type { PartyOption } from '@/features/parties/components/party-picker';
import { InvoiceStatusBadge } from '@/features/invoices/components/status-badge';
import { AgingTable } from './components/aging-table';
import { OwnerDeleteButton } from '@/components/shared/owner-delete-button';
import { PaymentActions } from './components/payment-actions';
import { PaymentForm } from './components/payment-form';
import { PaymentsTable } from './components/payments-table';
import { getPayment, openInvoices, partyAging, paymentListQuery } from './queries';

type Tab = 'receipt' | 'payment' | 'aging';
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const fmtOf = (org: { currency_code: string; locale: string; timezone: string }) =>
  orgFormat({ currencyCode: org.currency_code, locale: org.locale, timezone: org.timezone });
const todayIn = (tz: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());

function Tabs({ slug, current }: { slug: string; current: Tab }) {
  const tabs: { key: Tab; label: string; href: string }[] = [
    { key: 'receipt', label: 'Receipts', href: `/${slug}/payments` },
    { key: 'payment', label: 'Supplier payments', href: `/${slug}/payments?type=payment` },
    { key: 'aging', label: 'Aging', href: `/${slug}/payments/aging` },
  ];
  return (
    <nav aria-label="Payments" className="mb-4 flex gap-1 border-b">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? 'page' : undefined}
          className={cn(
            '-mb-px border-b-2 px-3 py-2 text-sm',
            t.key === current
              ? 'border-primary font-medium'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export async function PaymentListPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const { org, role } = await requireOrg(orgSlug);
  const direction: PaymentDirection = param(sp, 'type') === 'payment' ? 'payment' : 'receipt';
  const supabase = await createClient();
  const [{ rows, total, q }, any] = await Promise.all([
    paymentListQuery(org.id, direction, sp, { paged: true }),
    supabase
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', org.id)
      .eq('direction', direction),
  ]);
  const canWrite = can(role, 'payments.write');
  return (
    <>
      <PageHeader
        title="Payments"
        description="Money received from customers and paid to suppliers, matched to invoices."
        actions={
          canWrite ? (
            <Button asChild>
              <Link
                href={`/${org.slug}/payments/new${direction === 'payment' ? '?direction=payment' : ''}`}
              >
                <Plus /> {direction === 'receipt' ? 'Record receipt' : 'Record payment'}
              </Link>
            </Button>
          ) : undefined
        }
      />
      <Tabs slug={org.slug} current={direction} />
      <PaymentsTable
        key={direction}
        direction={direction}
        rows={rows}
        total={total}
        page={q.page}
        size={q.size}
        sort={q.sort}
        dir={q.dir}
        hasAny={(any.count ?? 0) > 0}
        canWrite={canWrite}
      />
    </>
  );
}

export async function PaymentNewPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const { org, role } = await requireOrg(orgSlug);
  if (!can(role, 'payments.write')) notFound();
  const direction: PaymentDirection = param(sp, 'direction') === 'payment' ? 'payment' : 'receipt';
  const partyId = uuidParam(sp, 'party');
  const invoiceId = uuidParam(sp, 'invoice');
  let party: PartyOption | null = null;
  let invoices: Awaited<ReturnType<typeof openInvoices>> = [];
  if (partyId) {
    const supabase = await createClient();
    const { data } = await supabase
      .from('parties')
      .select('id, name, code, tax_status, payment_terms_days, credit_limit')
      .eq('organization_id', org.id)
      .eq('id', partyId)
      .maybeSingle();
    if (data) {
      party = data;
      invoices = await openInvoices(org.id, data.id, direction);
    }
  }
  return (
    <>
      <PageHeader title={direction === 'receipt' ? 'Record receipt' : 'Record supplier payment'} />
      <PaymentForm
        direction={direction}
        today={todayIn(org.timezone)}
        initialParty={party}
        initialInvoices={invoices}
        {...(invoiceId && { focusInvoiceId: invoiceId })}
      />
    </>
  );
}

export async function PaymentDetailPage({ orgSlug, id }: { orgSlug: string; id: string }) {
  if (!isUuid(id)) notFound();
  const { org, role } = await requireOrg(orgSlug);
  const d = await getPayment(org.id, id);
  if (!d) notFound();
  const fmt = fmtOf(org);
  const p = d.payment;
  const isReceipt = p.direction === 'receipt';
  const isVoid = p.status === 'void';
  const unallocated = p.unallocated ?? 0;
  return (
    <>
      <PageHeader
        title={p.number}
        description={`${isReceipt ? 'Receipt' : 'Supplier payment'} · ${fmt.date(p.payment_date)}`}
        actions={
          isVoid ? (
            <Badge variant="destructive">Void</Badge>
          ) : unallocated > 0 ? (
            <Badge variant="warning">On account</Badge>
          ) : (
            <Badge variant="success">Allocated</Badge>
          )
        }
      />
      {can(role, 'payments.write') && (
        <div className="mb-6 flex flex-wrap gap-2">
          <PaymentActions
            id={p.id}
            number={p.number}
            direction={p.direction}
            partyId={p.party_id}
            unallocated={unallocated}
            isVoid={isVoid}
          />
          <OwnerDeleteButton kind="payment" id={p.id} label={p.number} redirectTo="payments" />
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="grid content-start gap-6">
          <Card>
            <CardContent className="grid gap-4 pt-0 text-sm sm:grid-cols-3">
              <div>
                <div className="text-muted-foreground">
                  {isReceipt ? 'Received from' : 'Paid to'}
                </div>
                <Link
                  className="font-medium text-primary hover:underline"
                  href={`/${org.slug}/${isReceipt ? 'customers' : 'suppliers'}/${p.party_id}?tab=statement`}
                >
                  {p.parties.name}
                </Link>
              </div>
              <div>
                <div className="text-muted-foreground">Method</div>
                <div>{PAYMENT_METHOD_LABELS[p.method]}</div>
              </div>
              {p.reference && (
                <div>
                  <div className="text-muted-foreground">Reference</div>
                  <div>{p.reference}</div>
                </div>
              )}
              {p.bank_account && (
                <div>
                  <div className="text-muted-foreground">Bank / account</div>
                  <div>{p.bank_account}</div>
                </div>
              )}
              {p.notes && (
                <div className="sm:col-span-3">
                  <div className="text-muted-foreground">Notes</div>
                  <p className="whitespace-pre-wrap">{p.notes}</p>
                </div>
              )}
              {isVoid && (
                <div className="sm:col-span-3">
                  <div className="text-muted-foreground">Voided {fmt.dateTime(p.voided_at)}</div>
                  <div>{p.void_reason}</div>
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Allocated to</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto px-0 sm:px-6">
              {d.allocations.length === 0 ? (
                <p className="px-2 text-sm text-muted-foreground sm:px-0">
                  Not allocated to any invoice.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="px-2 py-2 font-medium">Invoice</th>
                      <th className="px-2 py-2 font-medium">Date</th>
                      <th className="px-2 py-2 font-medium">Status</th>
                      <th className="px-2 py-2 text-right font-medium">Invoice total</th>
                      <th className="px-2 py-2 text-right font-medium">Allocated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.allocations.map((a) => (
                      <tr
                        key={a.id}
                        className={cn(
                          'border-b last:border-0',
                          isVoid && 'text-muted-foreground line-through',
                        )}
                      >
                        <td className="px-2 py-2 font-mono">
                          <Link
                            className="text-primary hover:underline"
                            href={`/${org.slug}/${isReceipt ? 'sales' : 'purchases'}/${a.invoices.id}`}
                          >
                            {a.invoices.number}
                          </Link>
                        </td>
                        <td className="px-2 py-2">{fmt.date(a.invoices.doc_date)}</td>
                        <td className="px-2 py-2">
                          <InvoiceStatusBadge status={a.invoices.status} kind={a.invoices.kind} />
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {fmt.amount(a.invoices.grand_total)}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {fmt.amount(a.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
        <Card aria-label="Payment summary" className="h-fit">
          <CardContent className="grid gap-2 pt-0 text-sm">
            <div className="flex justify-between">
              <span>{isReceipt ? 'Received' : 'Paid'}</span>
              <span className="tabular-nums">{fmt.amount(p.amount)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Tax withheld</span>
              <span className="tabular-nums">{fmt.amount(p.withheld_amount)}</span>
            </div>
            <div className="flex justify-between border-t pt-2 font-semibold">
              <span>Total settled</span>
              <span className="tabular-nums">{fmt.money(p.amount + p.withheld_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span>Allocated</span>
              <span className="tabular-nums">{fmt.amount(p.allocated_total)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>On account</span>
              <span className="tabular-nums">{fmt.amount(p.unallocated)}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export async function AgingPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const { org } = await requireOrg(orgSlug);
  const side: PaymentDirection = param(sp, 'side') === 'payment' ? 'payment' : 'receipt';
  const raw = param(sp, 'asOf');
  const asOf = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : todayIn(org.timezone);
  const rows = await partyAging(org.id, side, asOf);
  const fmt = fmtOf(org);
  return (
    <>
      <PageHeader
        title="Payments"
        description="Outstanding balances by how long they are overdue."
      />
      <Tabs slug={org.slug} current="aging" />
      <form className="mb-4 flex flex-wrap items-end gap-3" method="get">
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">Show</span>
          <select
            name="side"
            defaultValue={side}
            className="h-9 rounded-md border bg-background px-3 text-sm"
            aria-label="Receivables or payables"
          >
            <option value="receipt">Receivables (customers)</option>
            <option value="payment">Payables (suppliers)</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">As of</span>
          <Input type="date" name="asOf" defaultValue={asOf} className="w-44" />
        </label>
        <Button type="submit" variant="outline">
          Update
        </Button>
        <Button asChild variant="ghost">
          <a href={`/api/export/aging?org=${org.id}&side=${side}&asOf=${asOf}&format=xlsx`}>
            Export Excel
          </a>
        </Button>
      </form>
      <AgingTable
        rows={rows}
        fmt={fmt}
        orgSlug={org.slug}
        partyPath={side === 'receipt' ? 'customers' : 'suppliers'}
      />
      <p className="mt-3 text-xs text-muted-foreground">
        Days are counted from each invoice&apos;s due date. On-account amounts are payments not yet
        matched to an invoice.
      </p>
    </>
  );
}
