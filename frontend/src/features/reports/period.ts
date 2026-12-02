/** Date-range presets for reports and the dashboard (plain module: server + client). */
export type Preset = 'today' | 'month' | 'last_month' | 'quarter' | 'fy' | 'last_fy' | 'custom';

export const PRESET_LABELS: Record<Exclude<Preset, 'custom'>, string> = {
  today: 'Today',
  month: 'This month',
  last_month: 'Last month',
  quarter: 'This quarter',
  fy: 'This financial year',
  last_fy: 'Last financial year',
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

/** today: YYYY-MM-DD in the org's time zone; fyStart: 1–12 (July = 7). */
export function presetRange(
  preset: Exclude<Preset, 'custom'>,
  today: string,
  fyStart: number,
): { from: string; to: string } {
  const [y, m] = today.split('-').map(Number) as [number, number, number];
  const mi = m - 1;
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'month':
      return { from: iso(utc(y, mi, 1)), to: iso(utc(y, mi + 1, 0)) };
    case 'last_month':
      return { from: iso(utc(y, mi - 1, 1)), to: iso(utc(y, mi, 0)) };
    case 'quarter': {
      const q = Math.floor(mi / 3) * 3;
      return { from: iso(utc(y, q, 1)), to: iso(utc(y, q + 3, 0)) };
    }
    case 'fy':
    case 'last_fy': {
      const startYear = (mi >= fyStart - 1 ? y : y - 1) - (preset === 'last_fy' ? 1 : 0);
      return {
        from: iso(utc(startYear, fyStart - 1, 1)),
        to: iso(utc(startYear + 1, fyStart - 1, 0)),
      };
    }
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Resolve ?preset=&from=&to= into a range (defaults to this month). */
export function resolveRange(
  sp: { preset?: string; from?: string; to?: string },
  today: string,
  fyStart: number,
  fallback: Exclude<Preset, 'custom'> = 'month',
): { preset: Preset; from: string; to: string } {
  if (sp.from && sp.to && DATE.test(sp.from) && DATE.test(sp.to)) {
    return sp.from <= sp.to
      ? { preset: 'custom', from: sp.from, to: sp.to }
      : { preset: 'custom', from: sp.to, to: sp.from };
  }
  const p = (sp.preset && sp.preset in PRESET_LABELS ? sp.preset : fallback) as Exclude<
    Preset,
    'custom'
  >;
  return { preset: p, ...presetRange(p, today, fyStart) };
}
