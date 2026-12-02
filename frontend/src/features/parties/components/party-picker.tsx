'use client';
import * as React from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useOrg } from '@/components/shared/org-context';
import { cn } from '@/lib/utils';
import { searchParties } from '../actions';

export interface PartyOption {
  id: string;
  name: string;
  code: string | null;
  tax_status: 'registered' | 'unregistered';
  payment_terms_days: number;
  credit_limit: number | null;
}

export function PartyPicker({
  id,
  value,
  onChange,
  role,
  invalid,
  disabled,
}: {
  id?: string;
  value: PartyOption | null;
  onChange: (p: PartyOption) => void;
  role: 'customer' | 'supplier';
  invalid?: boolean;
  disabled?: boolean;
}) {
  const { org } = useOrg();
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState('');
  const [rows, setRows] = React.useState<PartyOption[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(() => {
      void searchParties({ organizationId: org.id, q, role }).then((r) => {
        if (cancelled) return;
        setRows(r.ok ? r.data : []);
        setLoading(false);
      });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, open, org.id, role]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          disabled={disabled}
          aria-expanded={open}
          aria-invalid={invalid}
          className={cn(
            'w-full justify-between font-normal',
            !value && 'text-muted-foreground',
            invalid && 'border-destructive',
          )}
        >
          <span className="truncate">{value ? value.name : `Choose a ${role}…`}</span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-72">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Search name, code or NTN…" value={q} onValueChange={setQ} />
          <CommandList>
            <CommandEmpty>{loading ? 'Searching…' : `No ${role}s found.`}</CommandEmpty>
            <CommandGroup>
              {rows.map((p) => (
                <CommandItem
                  key={p.id}
                  value={p.id}
                  onSelect={() => {
                    onChange(p);
                    setOpen(false);
                  }}
                >
                  <Check className={cn(value?.id === p.id ? 'opacity-100' : 'opacity-0')} />
                  <span className="truncate">{p.name}</span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {p.tax_status === 'registered' ? 'Registered' : 'Unregistered'}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
