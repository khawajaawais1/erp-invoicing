import 'server-only';
import {
  buildFbrPayload,
  FBR_URLS,
  parseFbrResponse,
  type FbrEnvironment,
  type FbrInvoiceInput,
} from '@erp/shared';
import { env } from '@/lib/env';
import { fbrFetch } from './egress';
import { createAdminClient } from '@/lib/supabase/admin';
import type { ServerSupabase } from '@/lib/supabase/server';

export type FbrOutcome =
  | { kind: 'problems'; problems: string[] }
  | {
      kind: 'done';
      status: 'accepted' | 'valid' | 'rejected' | 'error';
      fbrInvoiceNumber: string | null;
      errors: string[];
    };

type Addr = { line1?: string; line2?: string; city?: string; province?: string };
const join = (...p: (string | null | undefined)[]) =>
  p.filter((x) => x && x.trim()).join(', ') || null;

/** Builds the FBR input from the database as the signed-in user (RLS applies). */
async function loadInput(
  supabase: ServerSupabase,
  organizationId: string,
  invoiceId: string,
  scenarioId: string | null,
) {
  const { data: inv, error } = await supabase
    .from('invoices')
    .select(
      'id, kind, status, number, doc_date, original_invoice_id, party_snapshot, fbr_invoice_number, parties(name, ntn, cnic, tax_status, address)',
    )
    .eq('organization_id', organizationId)
    .eq('id', invoiceId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!inv) return { error: 'Document not found' } as const;
  if (inv.kind !== 'sale' && inv.kind !== 'credit_note')
    return { error: 'Only sales invoices and credit notes are reported to FBR.' } as const;
  if (inv.status === 'draft')
    return { error: 'Post the document before submitting it to FBR.' } as const;
  if (inv.fbr_invoice_number)
    return { error: `Already accepted by FBR as ${inv.fbr_invoice_number}.` } as const;

  const [org, lines, taxes, original] = await Promise.all([
    supabase
      .from('organizations')
      .select('name, legal_name, ntn, address')
      .eq('id', organizationId)
      .single(),
    supabase
      .from('invoice_lines')
      .select(
        'id, line_no, product_name, description, hs_code, uom_code, qty_base, value, discount, products(units!products_organization_id_base_unit_id_fkey(code))',
      )
      .eq('invoice_id', invoiceId)
      .order('line_no'),
    supabase
      .from('invoice_line_taxes')
      .select('line_id, code, kind, treatment, rate, amount, is_exempt')
      .eq('invoice_id', invoiceId),
    inv.original_invoice_id
      ? supabase
          .from('invoices')
          .select('fbr_invoice_number')
          .eq('id', inv.original_invoice_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  for (const r of [org, lines, taxes]) if (r.error) throw new Error(r.error.message);
  if (!org.data || !lines.data || !taxes.data) throw new Error('Could not load the document');

  const snap = (inv.party_snapshot ?? {}) as Record<string, unknown>;
  const str = (k: string, fb: string | null) => (typeof snap[k] === 'string' ? snap[k] : fb);
  const pa = (snap.address ?? inv.parties.address) as Addr;
  const oa = org.data.address as Addr;
  const registered = (str('taxStatus', inv.parties.tax_status) ?? '') === 'registered';

  const input: FbrInvoiceInput = {
    kind: inv.kind,
    number: inv.number ?? '',
    docDate: inv.doc_date,
    seller: {
      ntnCnic: org.data.ntn,
      name: org.data.legal_name || org.data.name,
      province: oa.province ?? null,
      address: join(oa.line1, oa.line2, oa.city),
    },
    buyer: {
      ntnCnic: registered
        ? str('ntn', inv.parties.ntn)
        : (str('ntn', inv.parties.ntn) ?? str('cnic', inv.parties.cnic)),
      name: str('name', inv.parties.name) ?? '',
      province: pa.province ?? null,
      address: join(pa.line1, pa.city),
      registered,
    },
    originalFbrNumber: original.data?.fbr_invoice_number ?? null,
    scenarioId,
    lines: lines.data.map((l) => ({
      hsCode: l.hs_code,
      description: l.description || l.product_name || '',
      hsUom: l.uom_code,
      baseUnitCode: l.products.units.code,
      qtyBase: String(l.qty_base),
      value: String(l.value),
      discount: String(l.discount),
      taxes: taxes.data
        .filter((t) => t.line_id === l.id)
        .map((t) => ({
          code: t.code,
          kind: t.kind,
          treatment: t.treatment,
          rate: t.rate === null ? null : String(t.rate),
          amount: String(t.amount),
          isExempt: t.is_exempt,
        })),
    })),
  };
  return { input } as const;
}

/**
 * Validate or post one document to FBR. The token is read with the service role
 * (never sent to the browser); the result is recorded server-side so it can't be forged.
 */
export async function submitToFbr(opts: {
  supabase: ServerSupabase;
  userId: string;
  organizationId: string;
  invoiceId: string;
  action: 'validate' | 'post';
  scenarioId?: string | null;
}): Promise<FbrOutcome | { kind: 'error'; message: string }> {
  const { supabase, userId, organizationId, invoiceId, action } = opts;
  const { data: settings } = await supabase
    .from('einvoice_settings')
    .select('*')
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (!settings?.enabled)
    return {
      kind: 'error',
      message: 'FBR e-invoicing is turned off. An owner or admin can enable it in Settings → FBR.',
    };
  const environment = settings.environment as FbrEnvironment;
  const scenarioId =
    environment === 'sandbox' ? opts.scenarioId || settings.default_scenario || 'SN001' : null;

  const admin = createAdminClient();
  if (!admin)
    return {
      kind: 'error',
      message: 'The server is missing SUPABASE_SERVICE_ROLE_KEY, which FBR submission needs.',
    };

  const loaded = await loadInput(supabase, organizationId, invoiceId, scenarioId);
  if ('error' in loaded) return { kind: 'error', message: loaded.error ?? 'Document not found' };
  const { payload, problems } = buildFbrPayload(loaded.input);
  if (problems.length) return { kind: 'problems', problems };

  const { data: cred } = await admin
    .from('einvoice_credentials')
    .select('token')
    .eq('organization_id', organizationId)
    .eq('environment', environment)
    .maybeSingle();
  if (!cred)
    return {
      kind: 'error',
      message: `No FBR ${environment} token saved. Add it in Settings → FBR.`,
    };

  const started = Date.now();
  let httpStatus: number | null = null;
  let body: unknown = null;
  let status: 'accepted' | 'valid' | 'rejected' | 'error';
  let errors: string[] = [];
  let fbrNumber: string | null = null;
  try {
    const url = env.FBR_API_BASE_URL
      ? `${env.FBR_API_BASE_URL}/${FBR_URLS[environment][action].split('/').pop() ?? ''}`
      : FBR_URLS[environment][action];
    const res = await fbrFetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cred.token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30_000),
    });
    httpStatus = res.status;
    const text = await res.text();
    try {
      body = JSON.parse(text);
    } catch {
      body = { raw: text.slice(0, 2000) };
    }
    if (res.status === 401) {
      status = 'error';
      errors = [
        'FBR rejected the token (401). Check the token and that this server IP is whitelisted with PRAL.',
      ];
    } else if (!res.ok) {
      status = 'error';
      errors = [`FBR returned HTTP ${String(res.status)}.`];
    } else {
      const parsed = parseFbrResponse(body);
      errors = parsed.errors;
      if (parsed.ok && action === 'post' && !parsed.fbrInvoiceNumber) {
        status = 'error';
        errors = ['FBR accepted the request but returned no invoice number.'];
      } else {
        status = parsed.ok ? (action === 'post' ? 'accepted' : 'valid') : 'rejected';
        fbrNumber = parsed.fbrInvoiceNumber;
      }
    }
  } catch (e) {
    console.error('FBR request failed', e instanceof Error ? (e.cause ?? e.message) : e);
    status = 'error';
    errors = [
      e instanceof Error && e.name === 'TimeoutError'
        ? 'FBR did not answer within 30 seconds. Try again.'
        : 'Could not reach FBR.',
    ];
  }

  const { error } = await admin.rpc('record_einvoice_result', {
    p_user_id: userId,
    p_invoice_id: invoiceId,
    p_environment: environment,
    p_action: action,
    p_scenario_id: scenarioId ?? '',
    p_status: status,
    p_http_status: httpStatus ?? 0,
    p_fbr_invoice_number: fbrNumber ?? '',
    p_errors: errors,
    p_request: JSON.parse(JSON.stringify(payload)) as never,
    p_response: (body ?? {}) as never,
    p_duration_ms: Date.now() - started,
  });
  if (error) return { kind: 'error', message: error.message };
  return { kind: 'done', status, fbrInvoiceNumber: fbrNumber, errors };
}
