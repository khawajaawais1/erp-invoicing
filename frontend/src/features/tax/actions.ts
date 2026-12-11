'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  appError,
  changeTaxRateSchema,
  dec,
  entityIdSchema,
  taxPreviewSchema,
  taxRuleSchema,
  taxTypeSchema,
  type TaxLineResult,
} from '@erp/shared';
import { decimalRow } from '@/lib/db';
import { ActionError, orgAction, unwrap } from '@/lib/safe-action';

type Raw = Record<string, unknown>;
const asDec = (v: unknown) => dec(typeof v === 'number' || typeof v === 'string' ? v : 0);
const money = (v: unknown) => asDec(v).toFixed(2);
const num = (v: unknown) =>
  typeof v === 'number' || typeof v === 'string' ? dec(v).toString() : null;

/** PostgREST returns numerics as JSON numbers; convert to the exact-string shape of computeTaxLine(). */
function normalisePreview(data: unknown): TaxLineResult {
  const r = data as Raw;
  const taxes = (r.taxes as Raw[]).map((t) => ({
    code: String(t.code),
    name: String(t.name),
    kind: t.kind as TaxLineResult['taxes'][number]['kind'],
    treatment: t.treatment as TaxLineResult['taxes'][number]['treatment'],
    rate: num(t.rate),
    amountPerUnit: num(t.amountPerUnit),
    base: t.kind === 'per_unit' ? (num(t.base) ?? '0') : money(t.base),
    amount: money(t.amount),
    isExempt: Boolean(t.isExempt),
  }));
  return {
    qtyBase: num(r.qtyBase) ?? '0',
    value: money(r.value),
    taxes,
    totalAdded: money(r.totalAdded),
    totalWithheld: money(r.totalWithheld),
    lineTotal: money(r.lineTotal),
  };
}

const done = () => {
  revalidatePath('/[orgSlug]/tax', 'page');
  return { ok: true as const };
};

function overlap(code: string | undefined) {
  if (code === '23P01') {
    return new ActionError(
      appError(
        'CONFLICT',
        'Another rule with the same scope already covers these dates. End it first, or use "New rate from…".',
        {
          effectiveFrom: ['Overlaps an existing rule'],
        },
      ),
    );
  }
  if (code === '23505')
    return new ActionError(
      appError('CONFLICT', 'That code is already used.', { code: ['Already used'] }),
    );
  return null;
}

export const saveTaxType = orgAction(
  { name: 'tax.saveType', capability: 'tax.manage' },
  taxTypeSchema,
  async ({ organizationId, id, ...d }, { supabase }) => {
    const row = {
      code: d.code,
      name: d.name,
      treatment: d.treatment,
      applies_to: d.appliesTo,
      sort_order: d.sortOrder,
      is_active: d.isActive,
      in_base: d.inBase,
      on_gross: d.onGross,
      description: d.description ?? null,
    };
    // kind is fixed after creation (existing rules depend on it)
    const res = id
      ? await supabase
          .from('tax_types')
          .update(row)
          .eq('id', id)
          .eq('organization_id', organizationId)
          .select('id')
      : await supabase
          .from('tax_types')
          .insert({ ...row, kind: d.kind, organization_id: organizationId })
          .select('id');
    const c = overlap(res.error?.code);
    if (c) throw c;
    unwrap(res);
    return done();
  },
);

export const saveTaxRule = orgAction(
  { name: 'tax.saveRule', capability: 'tax.manage' },
  taxRuleSchema,
  async ({ organizationId, id, ...d }, { supabase }) => {
    // d.kind is only used for validation; the DB checks the rule shape against the tax type.
    const row = {
      tax_type_id: d.taxTypeId,
      is_exempt: d.isExempt,
      rate: d.rate ?? null,
      amount_per_unit: d.amountPerUnit ?? null,
      unit_id: d.unitId ?? null,
      product_id: d.productId ?? null,
      hs_code_id: d.hsCodeId ?? null,
      tax_category: d.taxCategory ?? null,
      buyer_status: d.buyerStatus ?? null,
      effective_from: d.effectiveFrom,
      effective_to: d.effectiveTo ?? null,
      notes: d.notes ?? null,
    };
    const res = id
      ? await supabase
          .from('tax_rules')
          .update(decimalRow(row))
          .eq('id', id)
          .eq('organization_id', organizationId)
          .select('id')
      : await supabase
          .from('tax_rules')
          .insert(decimalRow({ ...row, organization_id: organizationId }))
          .select('id');
    const c = overlap(res.error?.code);
    if (c) throw c;
    unwrap(res);
    return done();
  },
);

/** "New rate from <date>": ends the rule the day before and starts the new rate (atomic). */
export const changeTaxRate = orgAction(
  { name: 'tax.changeRate', capability: 'tax.manage' },
  changeTaxRateSchema,
  async ({ ruleId, from, rate, amountPerUnit, isExempt }, { supabase }) => {
    const res = await supabase.rpc('change_tax_rate', {
      p_rule_id: ruleId,
      p_from: from,
      p_is_exempt: isExempt,
      ...(rate !== undefined && { p_rate: rate as unknown as number }),
      ...(amountPerUnit !== undefined && { p_amount_per_unit: amountPerUnit as unknown as number }),
    });
    const c = overlap(res.error?.code);
    if (c) throw c;
    unwrap(res);
    return done();
  },
);

export const endTaxRule = orgAction(
  { name: 'tax.endRule', capability: 'tax.manage' },
  entityIdSchema.extend({ on: z.iso.date() }),
  async ({ organizationId, id, on }, { supabase }) => {
    const { data, error } = await supabase
      .from('tax_rules')
      .update({ effective_to: on })
      .eq('id', id)
      .eq('organization_id', organizationId)
      .select('id');
    if (error?.code === '23514')
      throw new ActionError(
        appError('VALIDATION', 'The end date must be on or after the start date.'),
      );
    if (unwrap({ data, error }).length === 0)
      throw new ActionError(appError('FORBIDDEN', 'You cannot edit this rule.'));
    return done();
  },
);

export const deleteTaxRule = orgAction(
  { name: 'tax.deleteRule', capability: 'tax.manage' },
  entityIdSchema,
  async ({ organizationId, id }, { supabase }) => {
    unwrap(
      await supabase.from('tax_rules').delete().eq('id', id).eq('organization_id', organizationId),
    );
    return done();
  },
);

/** Calculator: resolve the rules in force and compute one line (same engine invoices will use). */
export const previewTax = orgAction(
  { name: 'tax.preview' },
  taxPreviewSchema,
  async (d, { supabase }) => {
    const { data, error } = await supabase.rpc('preview_line_tax', {
      p_org_id: d.organizationId,
      p_product_id: d.productId,
      p_unit_id: d.unitId,
      p_qty: d.qty as unknown as number,
      p_rate: d.rate as unknown as number,
      p_discount: d.discount as unknown as number,
      p_inclusive: d.inclusive,
      p_buyer_status: d.buyerStatus,
      p_doc_kind: d.docKind,
      p_date: d.date,
    });
    if (error) throw new ActionError(appError('VALIDATION', error.message));
    return normalisePreview(data);
  },
);
