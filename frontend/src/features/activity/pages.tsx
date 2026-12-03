import Link from 'next/link';
import { notFound } from 'next/navigation';
import { can } from '@erp/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/shared/page-header';
import { ReportFilters } from '@/features/reports/components/report-filters';
import { reportContext } from '@/features/reports/context';
import { param, uuidParam, type SearchParams } from '@/lib/list';
import { createClient } from '@/lib/supabase/server';
import { diffRows, ENTITY_FILTER, ENTITY_LABELS, entityHref } from './labels';

const PAGE = 50;
const ACTION_LABEL = { insert: 'Created', update: 'Changed', delete: 'Deleted' } as const;

export async function ActivityPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const c = await reportContext(orgSlug, sp);
  if (!can(c.role, 'members.manage')) notFound();
  const supabase = await createClient();
  const table = param(sp, 'entity');
  const actor = uuidParam(sp, 'user');
  const act = param(sp, 'action');
  const page = Math.max(1, Number(param(sp, 'page') ?? 1) || 1);
  const [{ data, error }, members] = await Promise.all([
    supabase.rpc('org_activity', {
      p_org_id: c.org.id,
      p_from: c.range.from,
      p_to: c.range.to,
      ...(table && (ENTITY_FILTER as readonly string[]).includes(table) && { p_table: table }),
      ...(actor && { p_actor: actor }),
      ...((act === 'insert' || act === 'update' || act === 'delete') && { p_action: act }),
      p_limit: PAGE,
      p_offset: (page - 1) * PAGE,
    }),
    supabase.rpc('org_member_directory', { p_org_id: c.org.id }),
  ]);
  if (error) throw new Error(error.message);
  const total = data[0]?.total ?? 0;
  const people = new Map((members.data ?? []).map((m) => [m.user_id, m.full_name || m.email]));
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const timeFmt = new Intl.DateTimeFormat(c.org.locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: c.org.timezone,
  });
  const link = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === 'string' && k !== 'page') q.set(k, v);
    q.set('page', String(p));
    return `?${q.toString()}`;
  };

  return (
    <>
      <PageHeader
        title="Activity"
        description="Every change to your data: who made it, when, and what changed. Visible to owners and admins."
      />
      <ReportFilters
        preset={c.range.preset}
        from={c.range.from}
        to={c.range.to}
        extras={[
          {
            param: 'entity',
            label: 'What',
            value: table ?? '',
            options: [
              { value: '', label: 'Everything' },
              ...ENTITY_FILTER.map((t) => ({ value: t, label: ENTITY_LABELS[t] ?? t })),
            ],
          },
          {
            param: 'user',
            label: 'Who',
            value: actor ?? '',
            options: [
              { value: '', label: 'Everyone' },
              ...(members.data ?? []).map((m) => ({
                value: m.user_id,
                label: m.full_name || m.email,
              })),
            ],
          },
          {
            param: 'action',
            label: 'Action',
            value: act ?? '',
            options: [
              { value: '', label: 'Any' },
              { value: 'insert', label: 'Created' },
              { value: 'update', label: 'Changed' },
              { value: 'delete', label: 'Deleted' },
            ],
          },
        ]}
      />
      <div className="rounded-lg border">
        {data.length === 0 && (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            No activity matches these filters.
          </p>
        )}
        <ul className="divide-y" aria-label="Activity">
          {data.map((a) => {
            const before = a.before as Record<string, unknown> | null;
            const after = a.after as Record<string, unknown> | null;
            const href = entityHref(c.org.slug, a.table_name, a.row_id, after, before);
            const rows = diffRows(a.action, a.changed_columns, before, after, {
              people,
              formatTime: (iso) => timeFmt.format(new Date(iso)),
            });
            const what = ENTITY_LABELS[a.table_name] ?? a.table_name.replace(/_/g, ' ');
            return (
              <li key={a.id} className="px-4 py-3 text-sm">
                <details>
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 [&::-webkit-details-marker]:hidden">
                    <span className="w-36 shrink-0 text-xs text-muted-foreground tabular-nums">
                      {timeFmt.format(new Date(a.at))}
                    </span>
                    <span className="font-medium">{a.actor_name || a.actor_email || 'System'}</span>
                    <Badge
                      variant={
                        a.action === 'delete'
                          ? 'destructive'
                          : a.action === 'insert'
                            ? 'success'
                            : 'secondary'
                      }
                    >
                      {ACTION_LABEL[a.action]}
                    </Badge>
                    <span>
                      {what}
                      {a.label &&
                        (href ? (
                          <>
                            {' '}
                            <Link href={href} className="font-mono text-primary hover:underline">
                              {a.label}
                            </Link>
                          </>
                        ) : (
                          <>
                            {' '}
                            <span className="font-mono">{a.label}</span>
                          </>
                        ))}
                    </span>
                    {a.action === 'update' && a.changed_columns.length > 0 && (
                      <span className="text-xs text-muted-foreground">
                        {a.changed_columns.slice(0, 5).join(', ').replace(/_/g, ' ')}
                        {a.changed_columns.length > 5 ? '…' : ''}
                      </span>
                    )}
                  </summary>
                  {rows.length > 0 && (
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full text-xs" aria-label="Changes">
                        <thead>
                          <tr className="text-left text-muted-foreground">
                            <th className="py-1 pr-4 font-medium">Field</th>
                            {a.action !== 'insert' && (
                              <th className="py-1 pr-4 font-medium">Before</th>
                            )}
                            {a.action !== 'delete' && <th className="py-1 font-medium">After</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((r) => (
                            <tr key={r.field} className="border-t align-top">
                              <td className="py-1 pr-4 text-muted-foreground">{r.field}</td>
                              {a.action !== 'insert' && (
                                <td className="max-w-xs py-1 pr-4 break-words">{r.before}</td>
                              )}
                              {a.action !== 'delete' && (
                                <td className="max-w-xs py-1 break-words">{r.after}</td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </details>
              </li>
            );
          })}
        </ul>
      </div>
      {total > PAGE && (
        <nav aria-label="Pages" className="mt-3 flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            {total.toLocaleString()} changes · page {page} of {pages}
          </span>
          <span className="flex gap-2">
            <Button
              asChild
              variant="outline"
              size="sm"
              aria-disabled={page <= 1}
              className={page <= 1 ? 'pointer-events-none opacity-50' : ''}
            >
              <Link href={link(page - 1)}>Previous</Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              aria-disabled={page >= pages}
              className={page >= pages ? 'pointer-events-none opacity-50' : ''}
            >
              <Link href={link(page + 1)}>Next</Link>
            </Button>
          </span>
        </nav>
      )}
    </>
  );
}
