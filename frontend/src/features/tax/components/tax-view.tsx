'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CalendarClock, MoreHorizontal, Pencil, Plus, Square, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { TAX_CATEGORY_LABELS } from '@erp/shared';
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
import { useCan, useOrg, useOrgFormat } from '@/components/shared/org-context';
import { deleteTaxRule, endTaxRule } from '../actions';
import type { TaxRuleRow, TaxTypeRow } from '../queries';
import {
  APPLIES_LABELS,
  BUYER_LABELS,
  ChangeRateForm,
  TaxRuleForm,
  TaxTypeForm,
  type RuleLookups,
} from './rule-forms';

type DialogState =
  | { kind: 'type'; row: TaxTypeRow | null }
  | { kind: 'rule'; type: TaxTypeRow; row: TaxRuleRow | null }
  | { kind: 'change'; type: TaxTypeRow; row: TaxRuleRow }
  | null;

const today = () => new Date().toISOString().slice(0, 10);

function status(r: TaxRuleRow, on: string): 'current' | 'future' | 'ended' {
  if (r.effective_from > on) return 'future';
  if (r.effective_to && r.effective_to < on) return 'ended';
  return 'current';
}

function scopeLabel(r: TaxRuleRow): string[] {
  const parts: string[] = [];
  if (r.products) parts.push(`${r.products.name} (${r.products.sku})`);
  if (r.hs_codes) parts.push(`HS ${r.hs_codes.code}`);
  if (r.tax_category) parts.push(TAX_CATEGORY_LABELS[r.tax_category]);
  if (r.buyer_status) parts.push(BUYER_LABELS[r.buyer_status]);
  return parts.length ? parts : ['Everything (default)'];
}

export function TaxView({
  types,
  rules,
  lookups,
}: {
  types: TaxTypeRow[];
  rules: TaxRuleRow[];
  lookups: RuleLookups;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const router = useRouter();
  const canEdit = useCan('tax.manage');
  const [dialog, setDialog] = React.useState<DialogState>(null);
  const [showEnded, setShowEnded] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const on = today();
  const close = () => {
    setDialog(null);
    router.refresh();
  };

  const act = (fn: () => Promise<{ ok: boolean; error?: { message: string } }>, msg: string) => {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(res.error?.message ?? 'Failed');
        return;
      }
      toast.success(msg);
      router.refresh();
    });
  };

  const valueOf = (t: TaxTypeRow, r: TaxRuleRow) =>
    r.is_exempt ? (
      <Badge variant="outline">Exempt</Badge>
    ) : t.kind === 'percentage' ? (
      `${String(r.rate)}%`
    ) : (
      `${fmt.amount(r.amount_per_unit)} / ${r.units?.code ?? '?'}`
    );

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={showEnded}
            onChange={(e) => {
              setShowEnded(e.target.checked);
            }}
          />
          Show ended rules (history)
        </label>
        {canEdit && (
          <Button
            variant="outline"
            onClick={() => {
              setDialog({ kind: 'type', row: null });
            }}
          >
            <Plus /> Add tax type
          </Button>
        )}
      </div>

      {types.map((t) => {
        const rank = { current: 0, future: 1, ended: 2 } as const;
        const specificity = (r: TaxRuleRow) =>
          (r.product_id ? 8 : 0) +
          (r.hs_code_id ? 4 : 0) +
          (r.tax_category ? 2 : 0) +
          (r.buyer_status ? 1 : 0);
        const typeRules = rules
          .filter((r) => r.tax_type_id === t.id)
          .filter((r) => showEnded || status(r, on) !== 'ended')
          .sort(
            (a, b) =>
              rank[status(a, on)] - rank[status(b, on)] ||
              specificity(a) - specificity(b) ||
              b.effective_from.localeCompare(a.effective_from),
          );
        return (
          <Card key={t.id} className={t.is_active ? undefined : 'opacity-70'}>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div className="grid gap-1.5">
                <CardTitle className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm text-muted-foreground">{t.code}</span> {t.name}
                  <Badge variant="secondary">
                    {t.kind === 'percentage' ? '% of value' : 'per unit'}
                  </Badge>
                  {t.treatment === 'withheld' && <Badge variant="warning">Withheld</Badge>}
                  {!t.is_active && <Badge variant="outline">Inactive</Badge>}
                </CardTitle>
                <CardDescription>
                  {APPLIES_LABELS[t.applies_to]}
                  {t.description ? ` · ${t.description}` : ''}
                </CardDescription>
              </div>
              {canEdit && (
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDialog({ kind: 'type', row: t });
                    }}
                  >
                    <Pencil /> Edit
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setDialog({ kind: 'rule', type: t, row: null });
                    }}
                  >
                    <Plus /> Add rule
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Applies to</TableHead>
                    <TableHead className="text-right">Rate</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead className="hidden lg:table-cell">Notes</TableHead>
                    <TableHead className="w-12">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {typeRules.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                        {t.kind === 'per_unit'
                          ? 'No rate set yet. Add a rule with the current amount per unit.'
                          : 'No rules.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    typeRules.map((r) => {
                      const st = status(r, on);
                      return (
                        <TableRow key={r.id} className={st === 'ended' ? 'opacity-60' : undefined}>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {scopeLabel(r).map((p) => (
                                <Badge key={p} variant="outline">
                                  {p}
                                </Badge>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {valueOf(t, r)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <span className="tabular-nums">
                              {fmt.date(r.effective_from)} →{' '}
                              {r.effective_to ? fmt.date(r.effective_to) : 'open'}
                            </span>
                            <Badge
                              variant={
                                st === 'current'
                                  ? 'success'
                                  : st === 'future'
                                    ? 'secondary'
                                    : 'outline'
                              }
                              className="ml-2"
                            >
                              {st === 'current'
                                ? 'In force'
                                : st === 'future'
                                  ? 'Upcoming'
                                  : 'Ended'}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden text-muted-foreground lg:table-cell">
                            {r.notes ?? '—'}
                          </TableCell>
                          <TableCell>
                            {canEdit && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    disabled={pending}
                                    aria-label="Rule actions"
                                  >
                                    <MoreHorizontal />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-52">
                                  {st !== 'ended' && (
                                    <DropdownMenuItem
                                      onSelect={() => {
                                        setDialog({ kind: 'change', type: t, row: r });
                                      }}
                                    >
                                      <CalendarClock /> New rate from…
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem
                                    onSelect={() => {
                                      setDialog({ kind: 'rule', type: t, row: r });
                                    }}
                                  >
                                    <Pencil /> Edit
                                  </DropdownMenuItem>
                                  {st === 'current' && !r.effective_to && (
                                    <DropdownMenuItem
                                      onSelect={() => {
                                        const d = window.prompt(
                                          'End this rule on (YYYY-MM-DD):',
                                          on,
                                        );
                                        if (d)
                                          act(
                                            () =>
                                              endTaxRule({
                                                organizationId: org.id,
                                                id: r.id,
                                                on: d,
                                              }),
                                            'Rule ended',
                                          );
                                      }}
                                    >
                                      <Square /> End rule…
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={() => {
                                      if (
                                        window.confirm(
                                          'Delete this rule? Prefer "End rule" to keep history.',
                                        )
                                      ) {
                                        act(
                                          () => deleteTaxRule({ organizationId: org.id, id: r.id }),
                                          'Rule deleted',
                                        );
                                      }
                                    }}
                                  >
                                    <Trash2 /> Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        );
      })}

      <Dialog
        open={dialog !== null}
        onOpenChange={(o) => {
          if (!o) setDialog(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {dialog?.kind === 'type'
                ? dialog.row
                  ? 'Edit tax type'
                  : 'Add tax type'
                : dialog?.kind === 'rule'
                  ? `${dialog.row ? 'Edit' : 'Add'} ${dialog.type.name} rule`
                  : dialog?.kind === 'change'
                    ? `New ${dialog.type.name} rate`
                    : ''}
            </DialogTitle>
            <DialogDescription>
              {dialog?.kind === 'rule'
                ? 'Rates are kept by date, so earlier invoices never change.'
                : 'Configure how this tax is charged.'}
            </DialogDescription>
          </DialogHeader>
          {dialog?.kind === 'type' && <TaxTypeForm row={dialog.row} onDone={close} />}
          {dialog?.kind === 'rule' && (
            <TaxRuleForm type={dialog.type} row={dialog.row} lookups={lookups} onDone={close} />
          )}
          {dialog?.kind === 'change' && (
            <ChangeRateForm type={dialog.type} row={dialog.row} onDone={close} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
