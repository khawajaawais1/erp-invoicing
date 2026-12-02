'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useOrg } from '@/components/shared/org-context';
import { deleteLookup, setLookupArchived } from '../actions';

export interface LookupRow {
  id: string;
  archived_at: string | null;
  is_system?: boolean;
}

export interface LookupColumn<T> {
  label: string;
  render: (row: T) => React.ReactNode;
  className?: string;
}

/** A master-data list with add / edit / archive / delete. Small lists render client-side. */
export function LookupSection<T extends LookupRow>({
  table,
  title,
  description,
  rows,
  columns,
  canEdit,
  renderForm,
  noun,
}: {
  table: 'units' | 'categories' | 'brands' | 'hs_codes' | 'warehouses';
  title: string;
  description: string;
  rows: T[];
  columns: LookupColumn<T>[];
  canEdit: boolean;
  noun: string;
  renderForm: (props: { row: T | null; onDone: () => void }) => React.ReactNode;
}) {
  const { org } = useOrg();
  const router = useRouter();
  const [editing, setEditing] = React.useState<T | null | 'new'>(null);
  const [showArchived, setShowArchived] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const visible = rows.filter((r) => showArchived || !r.archived_at);

  const run = (
    fn: () => Promise<{ ok: boolean; error?: { message: string } }>,
    success: string,
  ) => {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(res.error?.message ?? 'Failed');
        return;
      }
      toast.success(success);
      router.refresh();
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1.5">
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={showArchived}
              onChange={(e) => {
                setShowArchived(e.target.checked);
              }}
            />
            Show archived
          </label>
          {canEdit && (
            <Button
              size="sm"
              onClick={() => {
                setEditing('new');
              }}
            >
              <Plus /> Add {noun}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((c) => (
                <TableHead key={c.label} className={c.className}>
                  {c.label}
                </TableHead>
              ))}
              <TableHead className="w-12">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={columns.length + 1}
                  className="py-10 text-center text-muted-foreground"
                >
                  No {noun}s yet.
                </TableCell>
              </TableRow>
            ) : (
              visible.map((r) => (
                <TableRow key={r.id} className={r.archived_at ? 'opacity-60' : undefined}>
                  {columns.map((c, i) => (
                    <TableCell key={c.label} className={c.className}>
                      {c.render(r)}
                      {i === 0 && r.archived_at && (
                        <Badge variant="outline" className="ml-2">
                          Archived
                        </Badge>
                      )}
                      {i === 0 && r.is_system && (
                        <Badge variant="secondary" className="ml-2">
                          Standard
                        </Badge>
                      )}
                    </TableCell>
                  ))}
                  <TableCell>
                    {canEdit && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={pending}
                            aria-label="Actions"
                          >
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {!r.is_system && (
                            <DropdownMenuItem
                              onSelect={() => {
                                setEditing(r);
                              }}
                            >
                              <Pencil /> Edit
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onSelect={() => {
                              run(
                                () =>
                                  setLookupArchived({
                                    organizationId: org.id,
                                    table,
                                    id: r.id,
                                    archived: !r.archived_at,
                                  }),
                                r.archived_at ? 'Restored' : 'Archived',
                              );
                            }}
                          >
                            {r.archived_at ? (
                              <>
                                <ArchiveRestore /> Restore
                              </>
                            ) : (
                              <>
                                <Archive /> Archive
                              </>
                            )}
                          </DropdownMenuItem>
                          {!r.is_system && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onSelect={() => {
                                  if (
                                    !window.confirm(`Delete this ${noun}? This cannot be undone.`)
                                  )
                                    return;
                                  run(
                                    () => deleteLookup({ organizationId: org.id, table, id: r.id }),
                                    'Deleted',
                                  );
                                }}
                              >
                                <Trash2 /> Delete
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog
        open={editing !== null}
        onOpenChange={(o) => {
          if (!o) setEditing(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? `Add ${noun}` : `Edit ${noun}`}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {editing !== null &&
            renderForm({
              row: editing === 'new' ? null : editing,
              onDone: () => {
                setEditing(null);
                router.refresh();
              },
            })}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
