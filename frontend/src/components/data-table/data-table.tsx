'use client';
import * as React from 'react';
import Link from 'next/link';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type RowData,
  type VisibilityState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Columns3 } from 'lucide-react';
import { PAGE_SIZES } from '@erp/shared';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NativeSelect } from '@/components/ui/native-select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { useUrlState } from './use-url-state';

export interface ColumnMeta {
  /** Server-side sort key (column must be in the page's allow-list). */
  sortKey?: string;
  align?: 'left' | 'right';
  /** Hidden by default (user can enable it). */
  hidden?: boolean;
  className?: string;
  label?: string;
}

// Type TanStack's per-column `meta` with our fields.
declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type, @typescript-eslint/no-unused-vars -- module augmentation must match the generic signature
  interface ColumnMeta<TData extends RowData, TValue> extends DataTableColumnMeta {}
}
type DataTableColumnMeta = ColumnMeta;

interface Props<T> {
  /** Unique key: persists column visibility per table. */
  tableId: string;
  columns: ColumnDef<T>[];
  data: T[];
  total: number;
  page: number;
  size: number;
  sort: string;
  dir: 'asc' | 'desc';
  /** Optional link for a whole row. */
  rowHref?: (row: T) => string;
  getRowId?: (row: T) => string;
  toolbar?: React.ReactNode;
  empty?: React.ReactNode;
  footer?: React.ReactNode;
}

const meta = (c: { columnDef: { meta?: ColumnMeta } }): ColumnMeta => c.columnDef.meta ?? {};

/**
 * Server-driven data table: paging, sorting, search and filters live in the URL;
 * the page (Server Component) fetches exactly one page with RLS applied.
 */
export function DataTable<T>({
  tableId,
  columns,
  data,
  total,
  page,
  size,
  sort,
  dir,
  rowHref,
  getRowId,
  toolbar,
  empty,
  footer,
}: Props<T>) {
  const { set, pending } = useUrlState();
  const storageKey = `erp.table.${tableId}.columns`;
  const [visibility, setVisibility] = React.useState<VisibilityState>(() =>
    Object.fromEntries(columns.filter((c) => c.meta?.hidden).map((c) => [c.id ?? '', false])),
  );

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setVisibility(JSON.parse(saved) as VisibilityState);
    } catch {
      /* ignore */
    }
  }, [storageKey]);

  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: { columnVisibility: visibility },
    onColumnVisibilityChange: (updater) => {
      setVisibility((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      });
    },
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    rowCount: total,
  });

  const pages = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(total, page * size);

  const toggleSort = (key: string) => {
    if (sort === key) set({ sort: key, dir: dir === 'asc' ? 'desc' : 'asc' });
    else set({ sort: key, dir: 'asc' });
  };

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {toolbar}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="ml-auto h-9" aria-label="Choose columns">
              <Columns3 /> <span className="hidden sm:inline">Columns</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel>Show columns</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {table
              .getAllLeafColumns()
              .filter((c) => c.getCanHide())
              .map((c) => (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={c.getIsVisible()}
                    onChange={c.getToggleVisibilityHandler()}
                  />
                  {meta(c).label ?? c.id}
                </label>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div
        className={cn('rounded-xl border bg-card transition-opacity', pending && 'opacity-60')}
        aria-busy={pending}
      >
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id} className="hover:bg-transparent">
                {hg.headers.map((h) => {
                  const m = meta(h.column);
                  const active = m.sortKey && sort === m.sortKey;
                  return (
                    <TableHead
                      key={h.id}
                      className={cn(m.align === 'right' && 'text-right', m.className)}
                      aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    >
                      {h.isPlaceholder ? null : m.sortKey ? (
                        <button
                          type="button"
                          onClick={() => {
                            toggleSort(m.sortKey ?? '');
                          }}
                          className={cn(
                            'inline-flex items-center gap-1 hover:text-foreground',
                            m.align === 'right' && 'flex-row-reverse',
                          )}
                        >
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {active ? (
                            dir === 'asc' ? (
                              <ArrowUp className="size-3.5" />
                            ) : (
                              <ArrowDown className="size-3.5" />
                            )
                          ) : (
                            <ArrowUpDown className="size-3.5 opacity-40" />
                          )}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={table.getVisibleLeafColumns().length}
                  className="py-12 text-center text-muted-foreground"
                >
                  {empty ?? 'No results.'}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => {
                const href = rowHref?.(row.original);
                return (
                  <TableRow key={row.id} className={cn(href && 'cursor-pointer')}>
                    {row.getVisibleCells().map((cell, i) => {
                      const m = meta(cell.column);
                      const content = flexRender(cell.column.columnDef.cell, cell.getContext());
                      return (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            m.align === 'right' && 'text-right tabular-nums',
                            m.className,
                          )}
                        >
                          {href && i === 0 ? (
                            <Link href={href} className="font-medium hover:underline">
                              {content}
                            </Link>
                          ) : (
                            content
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })
            )}
          </TableBody>
          {footer}
        </Table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <p aria-live="polite">
          {total === 0 ? 'No rows' : `${String(from)}–${String(to)} of ${String(total)}`}
        </p>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2">
            <span className="hidden sm:inline">Rows</span>
            <NativeSelect
              aria-label="Rows per page"
              className="h-8 w-20"
              value={size}
              onChange={(e) => {
                set({ size: e.target.value });
              }}
            >
              {PAGE_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </NativeSelect>
          </label>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            disabled={page <= 1}
            onClick={() => {
              set({ page: page - 1 }, { resetPage: false });
            }}
            aria-label="Previous page"
          >
            <ChevronLeft />
          </Button>
          <span className="tabular-nums">
            {page} / {pages}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            disabled={page >= pages}
            onClick={() => {
              set({ page: page + 1 }, { resetPage: false });
            }}
            aria-label="Next page"
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  );
}
