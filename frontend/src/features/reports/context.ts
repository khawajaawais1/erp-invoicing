import 'server-only';
import { requireOrg } from '@/lib/auth';
import { orgFormat } from '@/lib/format';
import { param, type SearchParams } from '@/lib/list';
import { createClient } from '@/lib/supabase/server';
import { resolveRange } from './period';
import { canViewCost } from './queries';

/** Org, formatter, today, fiscal year start, cost visibility and the selected period. */
export async function reportContext(
  orgSlug: string,
  sp: SearchParams,
  fallback: 'month' | 'fy' = 'month',
) {
  const { org, role } = await requireOrg(orgSlug);
  const supabase = await createClient();
  const [{ data: o }, showCost] = await Promise.all([
    supabase
      .from('organizations')
      .select('fiscal_year_start_month, legal_name')
      .eq('id', org.id)
      .single(),
    canViewCost(org.id),
  ]);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: org.timezone }).format(new Date());
  const fyStart = o?.fiscal_year_start_month ?? 7;
  const range = resolveRange(
    { preset: param(sp, 'preset'), from: param(sp, 'from'), to: param(sp, 'to') },
    today,
    fyStart,
    fallback,
  );
  const fmt = orgFormat({
    currencyCode: org.currency_code,
    locale: org.locale,
    timezone: org.timezone,
  });
  return { org, role, fmt, today, fyStart, showCost, range, legalName: o?.legal_name ?? org.name };
}
