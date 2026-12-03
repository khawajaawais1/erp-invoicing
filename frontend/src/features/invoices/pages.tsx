import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Plus } from 'lucide-react';
import { can, dec, INVOICE_CAPABILITY, INVOICE_KIND_LABELS, type InvoiceKind } from '@erp/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/page-header';
import { requireOrg } from '@/lib/auth';
import { DeliveryBadge, TripStatusBadge } from '@/features/logistics/components/badges';
import { tripsForInvoice } from '@/features/logistics/queries';
import { orgFormat } from '@/lib/format';
import { param, type SearchParams } from '@/lib/list';
import { createClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';
import type { PartyOption } from '@/features/parties/components/party-picker';
import { documentSettings } from '@/features/organizations/document-settings';
import { SECTIONS, sectionOf, type InvoiceSection } from './config';
import { DocumentActions } from './components/document-actions';
import { ShareActions } from './components/share-actions';
import { InvoiceEditor, type EditorLine } from './components/invoice-editor';
import { InvoicesTable } from './components/invoices-table';
import { InvoiceStatusBadge } from './components/status-badge';
import { getInvoice, invoiceListQuery, type InvoiceDetail } from './queries';

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export async function InvoiceListPage({
  section,
  orgSlug,
  sp,
}: {
  section: InvoiceSection;
  orgSlug: string;
  sp: SearchParams;
}) {
  const { org, role } = await requireOrg(orgSlug);
  if (section === 'purchases' && !can(role, 'purchases.view')) notFound();
  const cfg = SECTIONS[section];
  const t = param(sp, 'type');
  const kind = cfg.tabs.find((x) => x.key === t)?.key ?? cfg.kind;
  const supabase = await createClient();
  const [{ rows, total, q }, any] = await Promise.all([
    invoiceListQuery(org.id, kind, sp, { paged: true }),
    supabase
      .from('invoices')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', org.id)
      .eq('kind', kind),
  ]);
  const canWrite = can(role, INVOICE_CAPABILITY[cfg.kind]);
  return (
    <>
      <PageHeader
        title={cfg.title}
        description={cfg.description}
        actions={
          canWrite ? (
            <Button asChild>
              <Link href={`/${org.slug}/${section}/new`}>
                <Plus /> {cfg.newLabel}
              </Link>
            </Button>
          ) : undefined
        }
      />
      {cfg.tabs.length > 1 && (
        <nav aria-label="Document type" className="mb-4 flex gap-1 border-b">
          {cfg.tabs.map((tab) => (
            <Link
              key={tab.key}
              href={
                tab.key === cfg.kind
                  ? `/${org.slug}/${section}`
                  : `/${org.slug}/${section}?type=${tab.key}`
              }
              aria-current={tab.key === kind ? 'page' : undefined}
              className={cn(
                '-mb-px border-b-2 px-3 py-2 text-sm',
                tab.key === kind
                  ? 'border-primary font-medium'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      )}
      <InvoicesTable
        key={kind}
        section={section}
        kind={kind}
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

async function warehouseOptions(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('warehouses')
    .select('id, name, is_default')
    .eq('organization_id', organizationId)
    .is('archived_at', null)
    .order('is_default', { ascending: false })
    .order('name');
  if (error) throw new Error(error.message);
  return data;
}

export async function InvoiceNewPage({
  section,
  orgSlug,
}: {
  section: InvoiceSection;
  orgSlug: string;
}) {
  const { org, role } = await requireOrg(orgSlug);
  const cfg = SECTIONS[section];
  if (!can(role, INVOICE_CAPABILITY[cfg.kind])) notFound();
  const supabase = await createClient();
  const [warehouses, { data: orgRow }] = await Promise.all([
    warehouseOptions(org.id),
    supabase.from('organizations').select('settings').eq('id', org.id).single(),
  ]);
  const docs = documentSettings(orgRow?.settings);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: org.timezone }).format(new Date());
  return (
    <>
      <PageHeader title={cfg.newLabel} />
      <InvoiceEditor
        kind={cfg.kind}
        warehouses={warehouses}
        initial={{
          party: null,
          warehouseId: '',
          docDate: today,
          dueDate: '',
          priceIncludesTax: false,
          supplierReference: '',
          notes: cfg.kind === 'sale' ? (docs.saleNotes ?? '') : '',
          terms:
            cfg.kind === 'sale'
              ? (docs.saleTerms ?? '')
              : cfg.kind === 'quotation'
                ? (docs.quotationTerms ?? '')
                : '',
          lines: [],
        }}
      />
    </>
  );
}

function editorLines(
  d: InvoiceDetail,
  isReturn: boolean,
  origRemaining: Map<string, number>,
): EditorLine[] {
  return d.lines.map((l) => {
    const p = l.products;
    return {
      key: l.id,
      product: {
        id: p.id,
        sku: p.sku,
        name: p.name,
        saleRate: p.sale_rate,
        purchaseRate: p.purchase_rate,
        units: p.product_units
          .map((u) => ({
            unitId: u.unit_id,
            code: u.units.code,
            factor: u.factor,
            isBase: u.is_base,
          }))
          .sort((a, b) => a.factor - b.factor),
      },
      unitId: l.unit_id,
      qty: String(l.qty),
      rate: String(l.rate),
      discount: String(l.discount),
      description: l.description ?? '',
      ...(l.original_line_id && { originalLineId: l.original_line_id }),
      ...(isReturn &&
        l.original_line_id &&
        origRemaining.has(l.original_line_id) && { maxQty: origRemaining.get(l.original_line_id) }),
    };
  });
}

export async function InvoiceEditPage({
  section,
  orgSlug,
  id,
}: {
  section: InvoiceSection;
  orgSlug: string;
  id: string;
}) {
  if (!isUuid(id)) notFound();
  const { org, role } = await requireOrg(orgSlug);
  const d = await getInvoice(org.id, id);
  if (!d) notFound();
  const inv = d.invoice;
  if (sectionOf(inv.kind) !== section) redirect(`/${org.slug}/${sectionOf(inv.kind)}/${id}/edit`);
  if (!can(role, INVOICE_CAPABILITY[inv.kind]) || inv.status !== 'draft')
    redirect(`/${org.slug}/${section}/${id}`);
  const isReturn = inv.kind === 'credit_note' || inv.kind === 'debit_note';
  const origRemaining = new Map<string, number>();
  if (isReturn && inv.original_invoice_id) {
    const o = await getInvoice(org.id, inv.original_invoice_id);
    for (const l of o?.lines ?? []) origRemaining.set(l.id, +(l.qty - l.returned_qty).toFixed(6));
  }
  const warehouses = await warehouseOptions(org.id);
  const p = inv.parties;
  const party: PartyOption = {
    id: p.id,
    name: p.name,
    code: p.code,
    tax_status: p.tax_status,
    payment_terms_days: p.payment_terms_days,
    credit_limit: p.credit_limit,
  };
  return (
    <>
      <PageHeader title={`Edit draft ${INVOICE_KIND_LABELS[inv.kind].toLowerCase()}`} />
      <InvoiceEditor
        kind={inv.kind}
        warehouses={warehouses}
        initial={{
          id: inv.id,
          party,
          warehouseId: inv.warehouse_id ?? '',
          docDate: inv.doc_date,
          dueDate: inv.due_date ?? '',
          priceIncludesTax: inv.price_includes_tax,
          supplierReference: inv.supplier_reference ?? '',
          notes: inv.notes ?? '',
          terms: inv.terms ?? '',
          lines: editorLines(d, isReturn, origRemaining),
        }}
      />
    </>
  );
}

export async function InvoiceDetailPage({
  section,
  orgSlug,
  id,
}: {
  section: InvoiceSection;
  orgSlug: string;
  id: string;
}) {
  if (!isUuid(id)) notFound();
  const { org, role } = await requireOrg(orgSlug);
  const d = await getInvoice(org.id, id);
  if (!d) notFound();
  const inv = d.invoice;
  if (sectionOf(inv.kind) !== section) redirect(`/${org.slug}/${sectionOf(inv.kind)}/${id}`);
  const fmt = orgFormat({
    currencyCode: org.currency_code,
    locale: org.locale,
    timezone: org.timezone,
  });
  const kind: InvoiceKind = inv.kind;
  const supabase = await createClient();
  const [settingsRes, subsRes, emailsRes] = await Promise.all([
    supabase
      .from('einvoice_settings')
      .select('enabled, environment, default_scenario')
      .eq('organization_id', org.id)
      .maybeSingle(),
    supabase
      .from('einvoice_submissions')
      .select(
        'id, created_at, environment, action, scenario_id, status, fbr_invoice_number, errors',
      )
      .eq('invoice_id', inv.id)
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('invoice_emails')
      .select('id, created_at, to_addresses, status, error')
      .eq('invoice_id', inv.id)
      .order('created_at', { ascending: false })
      .limit(10),
  ]);
  const deliveries = kind === 'sale' && inv.status !== 'draft' ? await tripsForInvoice(inv.id) : [];
  const einv = settingsRes.data;
  const fbrTarget =
    (kind === 'sale' || kind === 'credit_note') &&
    inv.status !== 'draft' &&
    !inv.fbr_invoice_number &&
    einv?.enabled &&
    can(role, 'sales.write')
      ? {
          environment: einv.environment as 'sandbox' | 'production',
          defaultScenario: einv.default_scenario,
        }
      : null;
  const snap =
    (inv.status === 'draft'
      ? null
      : (inv.party_snapshot as Record<string, string | null> | null)) ?? null;
  const party = {
    name: snap?.name ?? inv.parties.name,
    ntn: snap?.ntn ?? inv.parties.ntn ?? null,
    strn: snap?.strn ?? inv.parties.strn ?? null,
    cnic: snap?.cnic ?? inv.parties.cnic ?? null,
    status:
      (snap?.taxStatus ?? inv.parties.tax_status) === 'registered' ? 'Registered' : 'Unregistered',
  };

  // Tax summary by tax code
  const byTax = new Map<
    string,
    { name: string; amount: ReturnType<typeof dec>; withheld: boolean }
  >();
  for (const l of d.lines) {
    for (const t of l.taxes) {
      const cur = byTax.get(t.code) ?? {
        name: t.name,
        amount: dec(0),
        withheld: t.treatment === 'withheld',
      };
      cur.amount = cur.amount.plus(t.amount);
      byTax.set(t.code, cur);
    }
  }
  const title = inv.number ?? `Draft ${INVOICE_KIND_LABELS[kind].toLowerCase()}`;

  return (
    <>
      <PageHeader
        title={title}
        description={`${INVOICE_KIND_LABELS[kind]} · ${fmt.date(inv.doc_date)}`}
        actions={<InvoiceStatusBadge status={inv.status} kind={kind} />}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        <ShareActions
          id={inv.id}
          isDraft={inv.status === 'draft'}
          canSend={can(role, INVOICE_CAPABILITY[kind])}
          defaultTo={inv.parties.email ?? ''}
          defaultSubject={`${INVOICE_KIND_LABELS[kind]} ${inv.number ?? ''} from ${org.name}`}
          {...(fbrTarget && { fbr: fbrTarget })}
        />
        <DocumentActions
          id={inv.id}
          kind={kind}
          status={inv.status}
          number={inv.number}
          canWrite={can(role, INVOICE_CAPABILITY[kind])}
          credited={inv.credited_total}
          {...((kind === 'sale' || kind === 'purchase') &&
            (inv.status === 'posted' || inv.status === 'partially_paid') &&
            inv.balance !== null &&
            inv.balance > 0 &&
            can(role, 'payments.write') && {
              payHref: `/${org.slug}/payments/new?direction=${kind === 'sale' ? 'receipt' : 'payment'}&party=${inv.party_id}&invoice=${inv.id}`,
            })}
          lines={d.lines.map((l) => ({
            id: l.id,
            line_no: l.line_no,
            product_name: l.product_name ?? '',
            unit_code: l.unit_code ?? '',
            qty: l.qty,
            returned_qty: l.returned_qty,
          }))}
        />
      </div>

      <div className="grid gap-6">
        <Card>
          <CardContent className="grid gap-4 pt-0 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-muted-foreground">
                {SECTIONS[section].partyRole === 'customer' ? 'Customer' : 'Supplier'}
              </div>
              <div className="font-medium">{party.name}</div>
              <div className="text-xs text-muted-foreground">
                {party.status}
                {party.ntn ? ` · NTN ${party.ntn}` : ''}
                {party.strn ? ` · STRN ${party.strn}` : ''}
                {!party.ntn && party.cnic ? ` · CNIC ${party.cnic}` : ''}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">
                {kind === 'quotation' ? 'Valid until' : 'Due date'}
              </div>
              <div>{fmt.date(inv.due_date)}</div>
            </div>
            {inv.warehouses && (
              <div>
                <div className="text-muted-foreground">Warehouse</div>
                <div>{inv.warehouses.name}</div>
              </div>
            )}
            {inv.supplier_reference && (
              <div>
                <div className="text-muted-foreground">Supplier invoice no.</div>
                <div>{inv.supplier_reference}</div>
              </div>
            )}
            <div>
              <div className="text-muted-foreground">Prices</div>
              <div>{inv.price_includes_tax ? 'Tax inclusive' : 'Tax exclusive'}</div>
            </div>
            {deliveries.length > 0 && (
              <div>
                <div className="text-muted-foreground">Delivery</div>
                {deliveries.map((t) => (
                  <div key={t.trips.id} className="flex flex-wrap items-center gap-1">
                    <Link
                      className="font-mono text-primary hover:underline"
                      href={`/${org.slug}/logistics/trips/${t.trips.id}`}
                    >
                      {t.trips.number}
                    </Link>
                    {t.trips.status === 'cancelled' ? (
                      <TripStatusBadge status="cancelled" />
                    ) : (
                      <DeliveryBadge status={t.delivery_status} />
                    )}
                    {t.received_by && (
                      <span className="text-xs text-muted-foreground">{t.received_by}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
            {inv.cancel_reason && (
              <div className="sm:col-span-2">
                <div className="text-muted-foreground">Cancellation reason</div>
                <div>{inv.cancel_reason}</div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Lines</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto px-0 sm:px-6">
            <table className="w-full min-w-[48rem] text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-2 py-2 font-medium">#</th>
                  <th className="px-2 py-2 font-medium">Product</th>
                  <th className="px-2 py-2 font-medium">HS code</th>
                  <th className="px-2 py-2 text-right font-medium">Qty</th>
                  <th className="px-2 py-2 text-right font-medium">Rate</th>
                  <th className="px-2 py-2 text-right font-medium">Discount</th>
                  <th className="px-2 py-2 text-right font-medium">Value</th>
                  <th className="px-2 py-2 text-right font-medium">Tax</th>
                  <th className="px-2 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {d.lines.map((l) => (
                  <tr key={l.id} className="border-b align-top last:border-0">
                    <td className="px-2 py-2 text-muted-foreground tabular-nums">{l.line_no}</td>
                    <td className="px-2 py-2">
                      <div>{l.product_name}</div>
                      <div className="font-mono text-xs text-muted-foreground">{l.product_sku}</div>
                      {l.taxes.length > 0 && (
                        <div className="text-xs text-muted-foreground">
                          {l.taxes
                            .map(
                              (t) =>
                                `${t.code} ${t.rate !== null ? `${String(t.rate)}%` : `${fmt.amount(t.amount_per_unit)}/unit`}`,
                            )
                            .join(' · ')}
                        </div>
                      )}
                      {l.returned_qty > 0 && (
                        <div className="text-xs text-warning">
                          Returned {l.returned_qty} {l.unit_code}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2 font-mono text-xs">{l.hs_code ?? '—'}</td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {l.qty} {l.unit_code}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{fmt.amount(l.rate)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {l.discount > 0 ? fmt.amount(l.discount) : '—'}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{fmt.amount(l.value)}</td>
                    <td className="px-2 py-2 text-right text-muted-foreground tabular-nums">
                      {fmt.amount(l.tax_total)}
                    </td>
                    <td className="px-2 py-2 text-right font-medium tabular-nums">
                      {fmt.amount(l.line_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
          <div className="grid content-start gap-6">
            {(inv.notes || inv.terms) && (
              <Card>
                <CardContent className="grid gap-3 pt-0 text-sm">
                  {inv.notes && (
                    <div>
                      <div className="text-muted-foreground">Notes</div>
                      <p className="whitespace-pre-wrap">{inv.notes}</p>
                    </div>
                  )}
                  {inv.terms && (
                    <div>
                      <div className="text-muted-foreground">Terms</div>
                      <p className="whitespace-pre-wrap">{inv.terms}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
            {(inv.fbr_invoice_number || (subsRes.data?.length ?? 0) > 0) && (
              <Card>
                <CardHeader>
                  <CardTitle>FBR Digital Invoicing</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2 pt-0 text-sm">
                  {inv.fbr_invoice_number && (
                    <div>
                      FBR invoice no.{' '}
                      <span className="font-mono font-medium">{inv.fbr_invoice_number}</span>
                      {inv.fbr_environment === 'sandbox' && (
                        <span className="ml-2 text-xs text-warning">sandbox</span>
                      )}
                    </div>
                  )}
                  {subsRes.data?.map((x) => (
                    <div key={x.id} className="rounded-md border px-3 py-2">
                      <div className="flex justify-between gap-2">
                        <span>
                          {x.action === 'validate' ? 'Validation' : 'Submission'} · {x.environment}
                          {x.scenario_id ? ` · ${x.scenario_id}` : ''}
                        </span>
                        <span
                          className={
                            x.status === 'accepted' || x.status === 'valid'
                              ? 'text-success'
                              : 'text-destructive'
                          }
                        >
                          {x.status}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {fmt.dateTime(x.created_at)}
                      </div>
                      {x.errors.length > 0 && (
                        <ul className="mt-1 list-disc pl-4 text-xs text-destructive">
                          {x.errors.map((e) => (
                            <li key={e}>{e}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
            {(emailsRes.data?.length ?? 0) > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Emails</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-1 pt-0 text-sm">
                  {emailsRes.data?.map((m) => (
                    <div key={m.id} className="flex justify-between gap-2">
                      <span className="truncate">{m.to_addresses.join(', ')}</span>
                      <span
                        className={
                          m.status === 'sent' ? 'text-muted-foreground' : 'text-destructive'
                        }
                        title={m.error ?? undefined}
                      >
                        {m.status === 'sent' ? fmt.dateTime(m.created_at) : 'failed'}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
            {d.payments.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Payments</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2 pt-0 text-sm">
                  {d.payments.map((a) => (
                    <Link
                      key={a.id}
                      href={`/${org.slug}/payments/${a.payments.id}`}
                      className="flex items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-accent"
                    >
                      <span
                        className={
                          a.payments.status === 'void' ? 'text-muted-foreground line-through' : ''
                        }
                      >
                        <span className="font-mono">{a.payments.number}</span>
                        <span className="ml-2 text-muted-foreground">
                          {fmt.date(a.payments.payment_date)}
                        </span>
                      </span>
                      <span className="tabular-nums">
                        {a.payments.status === 'void' ? 'void' : fmt.amount(a.amount)}
                      </span>
                    </Link>
                  ))}
                </CardContent>
              </Card>
            )}
            {d.related.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Related documents</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2 pt-0 text-sm">
                  {d.related.map((r) => (
                    <Link
                      key={r.id}
                      href={`/${org.slug}/${sectionOf(r.kind)}/${r.id}`}
                      className="flex items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-accent"
                    >
                      <span>
                        {INVOICE_KIND_LABELS[r.kind]}{' '}
                        <span className="font-mono">{r.number ?? 'draft'}</span>
                        <span className="ml-2 text-muted-foreground">{fmt.date(r.doc_date)}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums">{fmt.amount(r.grand_total)}</span>
                        <InvoiceStatusBadge status={r.status} kind={r.kind} />
                      </span>
                    </Link>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
          <Card aria-label="Totals">
            <CardContent className="grid gap-2 pt-0 text-sm">
              <div className="flex justify-between">
                <span>Value excl. tax</span>
                <span className="tabular-nums">{fmt.amount(inv.value_total)}</span>
              </div>
              {[...byTax.entries()]
                .filter(([, t]) => !t.withheld)
                .map(([code, t]) => (
                  <div key={code} className="flex justify-between text-muted-foreground">
                    <span>{t.name}</span>
                    <span className="tabular-nums">{fmt.amount(t.amount.toFixed(2))}</span>
                  </div>
                ))}
              <div className="mt-1 flex justify-between border-t pt-2 text-base font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{fmt.money(inv.grand_total)}</span>
              </div>
              {[...byTax.entries()]
                .filter(([, t]) => t.withheld)
                .map(([code, t]) => (
                  <div key={code} className="flex justify-between text-xs text-muted-foreground">
                    <span>{t.name} (withheld)</span>
                    <span className="tabular-nums">{fmt.amount(t.amount.toFixed(2))}</span>
                  </div>
                ))}
              {(kind === 'sale' || kind === 'purchase') && inv.status !== 'draft' && (
                <>
                  {inv.credited_total > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>{kind === 'sale' ? 'Credited' : 'Debited'}</span>
                      <span className="tabular-nums">−{fmt.amount(inv.credited_total)}</span>
                    </div>
                  )}
                  {inv.amount_paid > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Paid</span>
                      <span className="tabular-nums">−{fmt.amount(inv.amount_paid)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-medium">
                    <span>Balance</span>
                    <span className="tabular-nums">{fmt.money(inv.balance)}</span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
