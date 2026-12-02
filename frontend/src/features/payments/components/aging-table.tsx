import Link from 'next/link';
import type { OrgFormat } from '@/lib/format';
import type { AgingRow } from '../queries';

const BUCKETS = [
  ['not_due', 'Not due'],
  ['d1_30', '1–30 days'],
  ['d31_60', '31–60'],
  ['d61_90', '61–90'],
  ['d90_plus', '90+'],
  ['on_account', 'On account'],
] as const;

export function AgingTable({
  rows,
  fmt,
  orgSlug,
  partyPath,
}: {
  rows: AgingRow[];
  fmt: OrgFormat;
  orgSlug: string;
  partyPath: 'customers' | 'suppliers';
}) {
  const sum = (k: (typeof BUCKETS)[number][0] | 'total') => rows.reduce((s, r) => s + r[k], 0);
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[52rem] text-sm" aria-label="Aging">
        <thead>
          <tr className="border-b bg-muted/40 text-left text-muted-foreground">
            <th className="px-3 py-2 font-medium">Party</th>
            {BUCKETS.map(([k, l]) => (
              <th key={k} className="px-3 py-2 text-right font-medium">
                {l}
              </th>
            ))}
            <th className="px-3 py-2 text-right font-medium">Balance</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={8} className="px-3 py-8 text-center text-muted-foreground">
                Nothing outstanding.
              </td>
            </tr>
          )}
          {rows.map((r) => (
            <tr key={r.party_id} className="border-b last:border-0">
              <td className="px-3 py-2">
                <Link
                  className="text-primary hover:underline"
                  href={`/${orgSlug}/${partyPath}/${r.party_id}?tab=statement`}
                >
                  {r.party_name}
                </Link>
                {r.party_code && (
                  <span className="ml-2 font-mono text-xs text-muted-foreground">
                    {r.party_code}
                  </span>
                )}
              </td>
              {BUCKETS.map(([k]) => (
                <td
                  key={k}
                  className={`px-3 py-2 text-right tabular-nums ${k === 'd90_plus' && r[k] > 0 ? 'text-destructive' : ''}`}
                >
                  {r[k] ? (k === 'on_account' ? `−${fmt.amount(r[k])}` : fmt.amount(r[k])) : ''}
                </td>
              ))}
              <td className="px-3 py-2 text-right font-medium tabular-nums">
                {fmt.amount(r.total)}
              </td>
            </tr>
          ))}
        </tbody>
        {rows.length > 0 && (
          <tfoot>
            <tr className="border-t bg-muted/40 font-medium">
              <td className="px-3 py-2">Total</td>
              {BUCKETS.map(([k]) => (
                <td key={k} className="px-3 py-2 text-right tabular-nums">
                  {sum(k) ? fmt.amount(sum(k)) : ''}
                </td>
              ))}
              <td className="px-3 py-2 text-right tabular-nums">{fmt.amount(sum('total'))}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
