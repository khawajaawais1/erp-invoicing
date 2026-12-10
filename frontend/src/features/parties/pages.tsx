import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Plus } from 'lucide-react';
import { can, type PartyInput } from '@erp/shared';
import { Input } from '@/components/ui/input';
import { orgFormat } from '@/lib/format';
import { cn } from '@/lib/utils';
import { StatementTable } from '@/features/payments/components/statement';
import { partyStatement } from '@/features/payments/queries';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { OwnerDeleteButton } from '@/components/shared/owner-delete-button';
import { PageHeader } from '@/components/shared/page-header';
import { requireOrg } from '@/lib/auth';
import { param, type SearchParams } from '@/lib/list';
import { createClient } from '@/lib/supabase/server';
import { PartiesTable } from './components/parties-table';
import { PartyForm } from './components/party-form';
import { getParty, partyListQuery, type PartyKind } from './queries';

const TITLES: Record<PartyKind, { title: string; noun: string; description: string }> = {
  customers: {
    title: 'Customers',
    noun: 'customer',
    description: 'Businesses and people you sell to.',
  },
  suppliers: { title: 'Suppliers', noun: 'supplier', description: 'Businesses you buy from.' },
};

/** Shared list page for /customers and /suppliers. */
export async function PartyListPage({
  kind,
  orgSlug,
  sp,
}: {
  kind: PartyKind;
  orgSlug: string;
  sp: SearchParams;
}) {
  const { org, role } = await requireOrg(orgSlug);
  const supabase = await createClient();
  const [{ rows, total, q }, any] = await Promise.all([
    partyListQuery(org.id, kind, sp, { paged: true }),
    supabase
      .from('parties')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', org.id)
      .eq(kind === 'customers' ? 'is_customer' : 'is_supplier', true),
  ]);
  const t = TITLES[kind];
  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          can(role, 'parties.write') ? (
            <Button asChild>
              <Link href={`/${org.slug}/${kind}/new`}>
                <Plus /> Add {t.noun}
              </Link>
            </Button>
          ) : undefined
        }
      />
      <PartiesTable
        kind={kind}
        rows={rows}
        total={total}
        page={q.page}
        size={q.size}
        sort={q.sort}
        dir={q.dir}
        hasAny={(any.count ?? 0) > 0}
      />
    </>
  );
}

export async function PartyNewPage({ kind, orgSlug }: { kind: PartyKind; orgSlug: string }) {
  const { role } = await requireOrg(orgSlug);
  if (!can(role, 'parties.write')) notFound();
  return (
    <>
      <PageHeader title={`New ${TITLES[kind].noun}`} />
      <div className="max-w-4xl">
        <PartyForm kind={kind} />
      </div>
    </>
  );
}

export async function PartyDetailPage({
  kind,
  orgSlug,
  partyId,
  sp = {},
}: {
  kind: PartyKind;
  orgSlug: string;
  partyId: string;
  sp?: SearchParams;
}) {
  if (!/^[0-9a-f-]{36}$/i.test(partyId)) notFound();
  const { org, role } = await requireOrg(orgSlug);
  const p = await getParty(org.id, partyId);
  if (!p) notFound();
  const tab = param(sp, 'tab') === 'statement' ? 'statement' : 'details';
  const isDate = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const from = isDate(param(sp, 'from'));
  const to = isDate(param(sp, 'to'));
  const fmt = orgFormat({
    currencyCode: org.currency_code,
    locale: org.locale,
    timezone: org.timezone,
  });
  const supabase = await createClient();
  const [statement, outstanding] = await Promise.all([
    tab === 'statement' ? partyStatement(p.id, from, to) : Promise.resolve([]),
    supabase.rpc('party_outstanding', { p_party_id: p.id }),
  ]);
  const owed = outstanding.data ?? 0;
  const base = `/${org.slug}/${kind}/${p.id}`;
  const addr = p.address as Record<string, string | undefined>;
  const defaults: Partial<PartyInput> = {
    code: p.code ?? '',
    name: p.name,
    legalName: p.legal_name ?? '',
    isCustomer: p.is_customer,
    isSupplier: p.is_supplier,
    taxStatus: p.tax_status,
    ntn: p.ntn ?? '',
    strn: p.strn ?? '',
    cnic: p.cnic ?? '',
    contactPerson: p.contact_person ?? '',
    phone: p.phone ?? '',
    email: p.email ?? '',
    city: addr.city ?? '',
    province: addr.province ?? '',
    addressLine: addr.line1 ?? '',
    creditLimit: p.credit_limit === null ? '' : String(p.credit_limit),
    paymentTermsDays: p.payment_terms_days,
    openingBalance: String(p.opening_balance),
    openingBalanceDirection: p.opening_balance_direction,
    openingBalanceDate: p.opening_balance_date ?? '',
    notes: p.notes ?? '',
  };
  return (
    <>
      <PageHeader
        title={p.name}
        description={[
          p.code,
          p.tax_status === 'registered' ? `NTN ${p.ntn ?? p.strn ?? ''}` : 'Unregistered',
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <span className="flex items-center gap-2">
            {p.archived_at && <Badge variant="outline">Archived</Badge>}
            <OwnerDeleteButton kind="party" id={p.id} label={p.name} redirectTo={kind} />
          </span>
        }
      />
      <nav aria-label="Party sections" className="mb-4 flex gap-1 border-b">
        {(
          [
            ['details', 'Details', base],
            ['statement', 'Statement', `${base}?tab=statement`],
          ] as const
        ).map(([k, label, href]) => (
          <Link
            key={k}
            href={href}
            aria-current={tab === k ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm',
              tab === k
                ? 'border-primary font-medium'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
      {tab === 'details' ? (
        <div className="grid max-w-5xl gap-6 lg:grid-cols-[1fr_18rem]">
          <PartyForm kind={kind} partyId={p.id} defaults={defaults} archived={!!p.archived_at} />
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Balance</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              <div className="text-xl font-semibold tabular-nums">
                {fmt.money(Math.abs(owed))}
                <span className="ml-1 text-sm font-normal text-muted-foreground">
                  {owed === 0
                    ? ''
                    : owed > 0
                      ? kind === 'customers'
                        ? 'receivable'
                        : 'they owe us'
                      : kind === 'customers'
                        ? 'customer credit'
                        : 'payable'}
                </span>
              </div>
              <Link
                className="text-primary underline-offset-4 hover:underline"
                href={`${base}?tab=statement`}
              >
                View statement
              </Link>
              <Link
                className="text-primary underline-offset-4 hover:underline"
                href={`/${org.slug}/${kind === 'customers' ? 'sales' : 'purchases'}?party=${p.id}`}
              >
                View {kind === 'customers' ? 'sales invoices' : 'purchase invoices'}
              </Link>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardContent className="grid gap-4 pt-0">
            <form method="get" className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="tab" value="statement" />
              <label className="grid gap-1 text-sm">
                <span className="text-muted-foreground">From</span>
                <Input type="date" name="from" defaultValue={from ?? ''} className="w-44" />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-muted-foreground">To</span>
                <Input type="date" name="to" defaultValue={to ?? ''} className="w-44" />
              </label>
              <Button type="submit" variant="outline">
                Show
              </Button>
              <Button asChild variant="ghost">
                <a
                  href={`/api/export/statement?org=${org.id}&party=${p.id}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}&format=xlsx`}
                >
                  Export Excel
                </a>
              </Button>
              {can(role, 'payments.write') && (
                <Button asChild className="ml-auto">
                  <Link
                    href={`/${org.slug}/payments/new?${kind === 'customers' ? '' : 'direction=payment&'}party=${p.id}`}
                  >
                    {kind === 'customers' ? 'Record receipt' : 'Record payment'}
                  </Link>
                </Button>
              )}
            </form>
            <StatementTable
              rows={statement}
              orgSlug={org.slug}
              fmt={fmt}
              payable={kind === 'suppliers'}
            />
          </CardContent>
        </Card>
      )}
    </>
  );
}
