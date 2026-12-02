import { formatMoney, formatQty, type DecimalInput } from '@erp/shared';

/** Formatting bound to an organization's currency / locale / time zone. */
export interface OrgFormat {
  money: (v: DecimalInput | null | undefined) => string;
  amount: (v: DecimalInput | null | undefined) => string;
  qty: (v: DecimalInput | null | undefined, unit?: string) => string;
  date: (v: string | Date | null | undefined) => string;
  dateTime: (v: string | Date | null | undefined) => string;
}

export function orgFormat(org: {
  currencyCode: string;
  locale: string;
  timezone: string;
}): OrgFormat {
  const d = new Intl.DateTimeFormat(org.locale, { dateStyle: 'medium', timeZone: org.timezone });
  const dt = new Intl.DateTimeFormat(org.locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: org.timezone,
  });
  const toDate = (v: string | Date) =>
    typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
      ? new Date(`${v}T12:00:00Z`)
      : new Date(v);
  return {
    money: (v) =>
      v === null || v === undefined
        ? '—'
        : formatMoney(v, { currency: org.currencyCode, locale: org.locale }),
    amount: (v) =>
      v === null || v === undefined
        ? '—'
        : formatMoney(v, { currency: org.currencyCode, locale: org.locale, showCurrency: false }),
    qty: (v, unit) => (v === null || v === undefined ? '—' : formatQty(v, org.locale, unit)),
    date: (v) => (v ? d.format(toDate(v)) : '—'),
    dateTime: (v) => (v ? dt.format(toDate(v)) : '—'),
  };
}
