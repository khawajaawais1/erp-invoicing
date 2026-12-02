'use client';
import { Badge } from '@/components/ui/badge';
import { useOrgFormat } from '@/components/shared/org-context';

interface Entry {
  id: number;
  action: string;
  changed_columns: string[] | null;
  before: unknown;
  after: unknown;
  at: string;
}

const HIDE = new Set([
  'updated_at',
  'updated_by',
  'created_at',
  'created_by',
  'organization_id',
  'id',
  'product_id',
]);

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'
    ? String(v)
    : JSON.stringify(v);
}

/** Change history from the audit log. */
export function ProductHistory({ entries, canView }: { entries: Entry[]; canView: boolean }) {
  const fmt = useOrgFormat();
  if (!canView)
    return (
      <p className="text-sm text-muted-foreground">
        Change history is visible to owners and admins.
      </p>
    );
  if (entries.length === 0)
    return <p className="text-sm text-muted-foreground">No changes recorded.</p>;
  return (
    <ol className="grid gap-3">
      {entries.map((e) => {
        const before = (e.before ?? {}) as Record<string, unknown>;
        const after = (e.after ?? {}) as Record<string, unknown>;
        const cols = (e.changed_columns ?? Object.keys(after)).filter((c) => !HIDE.has(c));
        return (
          <li key={e.id} className="rounded-lg border p-3 text-sm">
            <div className="mb-1 flex items-center gap-2">
              <Badge
                variant={
                  e.action === 'delete'
                    ? 'destructive'
                    : e.action === 'insert'
                      ? 'success'
                      : 'secondary'
                }
              >
                {e.action}
              </Badge>
              <span className="text-muted-foreground">{fmt.dateTime(e.at)}</span>
            </div>
            {e.action === 'update' && (
              <ul className="grid gap-0.5">
                {cols.map((c) => (
                  <li key={c}>
                    <span className="font-medium">{c.replace(/_/g, ' ')}</span>:{' '}
                    <span className="text-muted-foreground line-through">{show(before[c])}</span> →{' '}
                    {show(after[c])}
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
