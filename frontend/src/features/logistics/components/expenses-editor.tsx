'use client';
import { Plus, Trash2 } from 'lucide-react';
import {
  TRIP_EXPENSE_CATEGORIES,
  TRIP_EXPENSE_LABELS,
  type TripExpenseCategory,
} from '@erp/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';

export interface ExpenseLine {
  key: string;
  category: TripExpenseCategory;
  description: string;
  liters: string;
  amount: string;
}

let seq = 0;
export const newExpense = (category: TripExpenseCategory = 'fuel'): ExpenseLine => ({
  key: `e${String(++seq)}`,
  category,
  description: '',
  liters: '',
  amount: '',
});

export function ExpensesEditor({
  lines,
  onChange,
  errors,
}: {
  lines: ExpenseLine[];
  onChange: (lines: ExpenseLine[]) => void;
  errors?: Record<string, string[]>;
}) {
  const update = (key: string, patch: Partial<ExpenseLine>) => {
    onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };
  return (
    <div className="grid gap-2">
      {lines.map((l, i) => {
        const n = String(i + 1);
        return (
          <div key={l.key} className="grid gap-2 sm:grid-cols-[10rem_1fr_7rem_9rem_auto]">
            <NativeSelect
              aria-label={`Expense ${n} type`}
              value={l.category}
              onChange={(e) => {
                update(l.key, { category: e.target.value as TripExpenseCategory });
              }}
            >
              {TRIP_EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {TRIP_EXPENSE_LABELS[c]}
                </option>
              ))}
            </NativeSelect>
            <Input
              aria-label={`Expense ${n} description`}
              placeholder="Pump, slip no., toll plaza…"
              value={l.description}
              onChange={(e) => {
                update(l.key, { description: e.target.value });
              }}
            />
            <Input
              aria-label={`Expense ${n} litres`}
              inputMode="decimal"
              className="text-right"
              placeholder={l.category === 'fuel' ? 'Litres' : '—'}
              disabled={l.category !== 'fuel'}
              value={l.liters}
              onChange={(e) => {
                update(l.key, { liters: e.target.value });
              }}
            />
            <Input
              aria-label={`Expense ${n} amount`}
              inputMode="decimal"
              className="text-right"
              placeholder="Amount"
              aria-invalid={!!errors?.[`expenses.${String(i)}.amount`]}
              value={l.amount}
              onChange={(e) => {
                update(l.key, { amount: e.target.value });
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove expense ${n}`}
              onClick={() => {
                onChange(lines.filter((x) => x.key !== l.key));
              }}
            >
              <Trash2 />
            </Button>
          </div>
        );
      })}
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            onChange([...lines, newExpense(lines.length ? 'other' : 'fuel')]);
          }}
        >
          <Plus /> Add expense
        </Button>
      </div>
    </div>
  );
}

export const expensePayload = (lines: ExpenseLine[]) =>
  lines
    .filter((l) => l.amount.trim() || l.description.trim())
    .map((l) => ({
      category: l.category,
      description: l.description,
      liters: l.category === 'fuel' ? l.liters.trim() : '',
      amount: l.amount.trim(),
    }));
