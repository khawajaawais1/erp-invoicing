'use client';
import * as React from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { useOrg } from '@/components/shared/org-context';
import { cn } from '@/lib/utils';
import { searchProducts, type ProductSearchResult } from '../actions';

/** Searchable product combobox (server-side search, debounced). */
export function ProductPicker({
  id,
  value,
  onChange,
  trackedOnly = false,
  invalid,
  ref,
  ariaLabel,
}: {
  id?: string;
  value: ProductSearchResult | null;
  onChange: (p: ProductSearchResult | null) => void;
  trackedOnly?: boolean;
  invalid?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
  ariaLabel?: string;
}) {
  const { org } = useOrg();
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState('');
  const [results, setResults] = React.useState<ProductSearchResult[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(() => {
      void searchProducts({ organizationId: org.id, q, trackedOnly }).then((res) => {
        if (cancelled) return;
        setResults(res.ok ? res.data : []);
        setLoading(false);
      });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, open, org.id, trackedOnly]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          ref={ref}
          aria-label={ariaLabel}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid}
          className={cn(
            'w-full justify-between font-normal',
            !value && 'text-muted-foreground',
            invalid && 'border-destructive',
          )}
        >
          <span className="truncate">
            {value ? `${value.name} · ${value.sku}` : 'Choose a product…'}
          </span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-72">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Search name, SKU or barcode…" value={q} onValueChange={setQ} />
          <CommandList>
            <CommandEmpty>{loading ? 'Searching…' : 'No products found.'}</CommandEmpty>
            <CommandGroup>
              {results.map((p) => (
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
                  <span className="ml-auto font-mono text-xs text-muted-foreground">{p.sku}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
