import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Plus } from 'lucide-react';
import { can, type PartyInput } from '@erp/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/page-header';
import { requireOrg } from '@/lib/auth';
import type { SearchParams } from '@/lib/list';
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
}: {
  kind: PartyKind;
  orgSlug: string;
  partyId: string;
}) {
  if (!/^[0-9a-f-]{36}$/i.test(partyId)) notFound();
  const { org } = await requireOrg(orgSlug);
  const p = await getParty(org.id, partyId);
  if (!p) notFound();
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
        actions={p.archived_at ? <Badge variant="outline">Archived</Badge> : undefined}
      />
      <div className="grid max-w-5xl gap-6 lg:grid-cols-[1fr_18rem]">
        <PartyForm kind={kind} partyId={p.id} defaults={defaults} archived={!!p.archived_at} />
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Statement</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            <Link
              className="text-primary underline-offset-4 hover:underline"
              href={`/${org.slug}/${kind === 'customers' ? 'sales' : 'purchases'}?party=${p.id}`}
            >
              View {kind === 'customers' ? 'sales invoices' : 'purchase invoices'}
            </Link>
            <span className="text-muted-foreground">
              Payments and the running statement arrive with Phase 4B.
            </span>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
