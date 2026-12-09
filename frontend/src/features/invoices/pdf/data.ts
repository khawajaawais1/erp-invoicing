import 'server-only';
import { amountInWords, dec, PROVINCE_LABELS, type Province } from '@erp/shared';
import { createClient } from '@/lib/supabase/server';
import { documentSettings } from '@/features/organizations/document-settings';
import { getInvoice } from '../queries';

type Addr = {
  line1?: string;
  line2?: string;
  city?: string;
  province?: string;
  phone?: string;
  email?: string;
};

const join = (...p: (string | null | undefined)[]) => p.filter((x) => x && x.trim()).join(', ');
const province = (v: string | undefined) =>
  v && v in PROVINCE_LABELS ? PROVINCE_LABELS[v as Province] : v;

/** Everything the printed document needs, loaded as the signed-in user (RLS applies). */
export async function loadInvoicePrintData(organizationId: string, id: string) {
  const supabase = await createClient();
  const [detail, orgRes] = await Promise.all([
    getInvoice(organizationId, id),
    supabase
      .from('organizations')
      .select(
        'id, name, legal_name, ntn, strn, address, logo_path, currency_code, locale, timezone, settings',
      )
      .eq('id', organizationId)
      .single(),
  ]);
  if (!detail || orgRes.error) return null;
  const org = orgRes.data;
  const inv = detail.invoice;

  let logo: string | null = null;
  if (org.logo_path) {
    const { data } = await supabase.storage.from('org-assets').download(org.logo_path);
    if (data && data.size < 1_500_000 && /image\/(png|jpe?g)/.test(data.type)) {
      logo = `data:${data.type};base64,${Buffer.from(await data.arrayBuffer()).toString('base64')}`;
    }
  }

  const oa = org.address as Addr;
  const snap =
    (inv.status === 'draft' ? null : (inv.party_snapshot as Record<string, unknown> | null)) ??
    null;
  const pa = (snap?.address ?? inv.parties.address) as Addr;
  const s = (k: string, fallback: string | null) =>
    snap && typeof snap[k] === 'string' ? snap[k] : fallback;

  // tax summary by code
  const byTax = new Map<
    string,
    { name: string; rate: string; amount: ReturnType<typeof dec>; withheld: boolean }
  >();
  for (const l of detail.lines) {
    for (const t of l.taxes) {
      const key = `${t.code}|${t.rate ?? t.amount_per_unit ?? ''}`;
      const cur = byTax.get(key) ?? {
        name: t.name,
        rate: t.rate !== null ? `${String(t.rate)}%` : `${String(t.amount_per_unit ?? '')}/unit`,
        amount: dec(0),
        withheld: t.treatment === 'withheld',
      };
      cur.amount = cur.amount.plus(t.amount);
      byTax.set(key, cur);
    }
  }

  return {
    org: {
      name: org.name,
      legalName: org.legal_name,
      ntn: org.ntn,
      strn: org.strn,
      address: join(oa.line1, oa.line2, oa.city, province(oa.province)),
      phone: oa.phone ?? null,
      email: oa.email ?? null,
      logo,
      footer: documentSettings(org.settings).footer,
      bankDetails: documentSettings(org.settings).bankDetails,
      receiptWidth: documentSettings(org.settings).receiptWidth,
      labelSize: documentSettings(org.settings).labelSize,
      currency: org.currency_code,
      locale: org.locale,
      timezone: org.timezone,
    },
    invoice: {
      id: inv.id,
      kind: inv.kind,
      status: inv.status,
      number: inv.number,
      docDate: inv.doc_date,
      dueDate: inv.due_date,
      supplierReference: inv.supplier_reference,
      priceIncludesTax: inv.price_includes_tax,
      notes: inv.notes,
      terms: inv.terms,
      valueTotal: inv.value_total,
      taxTotal: inv.tax_total,
      grandTotal: inv.grand_total,
      amountPaid: inv.amount_paid,
      credited: inv.credited_total,
      balance: inv.balance ?? 0,
      fbrNumber: inv.fbr_invoice_number,
      fbrEnvironment: inv.fbr_environment,
      originalNumber: detail.related.find((r) => r.id === inv.original_invoice_id)?.number ?? null,
      amountInWords: amountInWords(String(inv.grand_total), org.currency_code),
    },
    party: {
      name: s('name', inv.parties.name) ?? '',
      ntn: s('ntn', inv.parties.ntn),
      strn: s('strn', inv.parties.strn),
      cnic: s('cnic', inv.parties.cnic),
      registered: (s('taxStatus', inv.parties.tax_status) ?? '') === 'registered',
      address: join(pa.line1, pa.city, province(pa.province)),
      phone: s('phone', inv.parties.phone),
      email: inv.parties.email,
    },
    lines: detail.lines.map((l) => ({
      no: l.line_no,
      name: l.product_name ?? '',
      sku: l.product_sku ?? '',
      description: l.description,
      hsCode: l.hs_code,
      qty: l.qty,
      unit: l.unit_code ?? '',
      rate: l.rate,
      discount: l.discount,
      value: l.value,
      taxTotal: l.tax_total,
      total: l.line_total,
      taxLabel: l.taxes
        .map((t) => (t.rate !== null ? `${t.code} ${String(t.rate)}%` : t.code))
        .join(', '),
    })),
    taxes: [...byTax.values()].map((t) => ({ ...t, amount: t.amount.toFixed(2) })),
  };
}
export type InvoicePrintData = NonNullable<Awaited<ReturnType<typeof loadInvoicePrintData>>>;
