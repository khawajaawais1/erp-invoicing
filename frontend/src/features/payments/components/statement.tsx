import Link from 'next/link';
import type { OrgFormat } from '@/lib/format';
import type { StatementRow } from '../queries';

const HREF: Record<string, string> = {
  sale: 'sales',
  credit_note: 'sales',
  purchase: 'purchases',
  debit_note: 'purchases',
  receipt: 'payments',
  payment: 'payments',
};

/** Statement of account table (server component). Balance >0: party owes us. */
export function StatementTable({
  rows,
  orgSlug,
  fmt,
  payable,
}: {
  rows: StatementRow[];
  orgSlug: string;
  fmt: OrgFormat;
  payable: boolean;
}) {
  const show = (b: number) => `${fmt.amount(Math.abs(b))}${b === 0 ? '' : b > 0 ? ' Dr' : ' Cr'}`;
  const totals = rows.reduce((t, r) => ({ dr: t.dr + r.debit, cr: t.cr + r.credit }), {
    dr: 0,
    cr: 0,
  });
  const closing = rows.length ? (rows[rows.length - 1]?.balance ?? 0) : 0;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-sm" aria-label="Statement of account">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th className="px-2 py-2 font-medium">Date</th>
            <th className="px-2 py-2 font-medium">Document</th>
            <th className="px-2 py-2 font-medium">Details</th>
            <th className="px-2 py-2 text-right font-medium">Debit</th>
            <th className="px-2 py-2 text-right font-medium">Credit</th>
            <th className="px-2 py-2 text-right font-medium">Balance</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="px-2 py-6 text-center text-muted-foreground">
                No transactions in this period.
              </td>
            </tr>
          )}
          {rows.map((r) => (
            <tr key={String(r.line_no)} className="border-b last:border-0">
              <td className="px-2 py-2 whitespace-nowrap">
                {r.entry_date ? fmt.date(r.entry_date) : '—'}
              </td>
              <td className="px-2 py-2 font-mono text-xs">
                {r.doc_id && r.number ? (
                  <Link
                    className="text-primary hover:underline"
                    href={`/${orgSlug}/${HREF[r.entry_type] ?? 'sales'}/${r.doc_id}`}
                  >
                    {r.number}
                  </Link>
                ) : (
                  '—'
                )}
              </td>
              <td className="px-2 py-2">{r.description}</td>
              <td className="px-2 py-2 text-right tabular-nums">
                {r.debit ? fmt.amount(r.debit) : ''}
              </td>
              <td className="px-2 py-2 text-right tabular-nums">
                {r.credit ? fmt.amount(r.credit) : ''}
              </td>
              <td className="px-2 py-2 text-right tabular-nums">{show(r.balance)}</td>
            </tr>
          ))}
        </tbody>
        {rows.length > 0 && (
          <tfoot>
            <tr className="border-t font-medium">
              <td colSpan={3} className="px-2 py-2">
                Closing balance{' '}
                {closing === 0
                  ? ''
                  : closing > 0
                    ? payable
                      ? '(supplier owes us)'
                      : '(owed to us)'
                    : payable
                      ? '(we owe)'
                      : '(customer credit)'}
              </td>
              <td className="px-2 py-2 text-right tabular-nums">{fmt.amount(totals.dr)}</td>
              <td className="px-2 py-2 text-right tabular-nums">{fmt.amount(totals.cr)}</td>
              <td className="px-2 py-2 text-right tabular-nums">{show(closing)}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
