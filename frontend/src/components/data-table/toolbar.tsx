'use client';
import * as React from 'react';
import { Download, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';
import { useUrlState } from './use-url-state';

/** Debounced search box bound to ?q= */
export function SearchFilter({
  placeholder = 'Search…',
  className,
}: {
  placeholder?: string;
  className?: string;
}) {
  const { params, set } = useUrlState();
  const [value, setValue] = React.useState(params.get('q') ?? '');
  const first = React.useRef(true);

  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      set({ q: value.trim() || null });
    }, 300);
    return () => {
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to typing
  }, [value]);

  return (
    <div className={cn('relative w-full sm:w-64', className)}>
      <Search
        className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        className="pl-8"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
        }}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          className="absolute top-2.5 right-2.5 text-muted-foreground hover:text-foreground"
          onClick={() => {
            setValue('');
          }}
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

/** Select bound to a URL param (empty = no filter). */
export function SelectFilter({
  param,
  label,
  options,
  allLabel = 'All',
}: {
  param: string;
  label: string;
  options: readonly { value: string; label: string }[];
  allLabel?: string;
}) {
  const { params, set } = useUrlState();
  return (
    <NativeSelect
      aria-label={label}
      wrapperClassName="w-[calc(50%-0.25rem)] sm:w-44"
      className="h-9 w-full"
      value={params.get(param) ?? ''}
      onChange={(e) => {
        set({ [param]: e.target.value || null });
      }}
    >
      <option value="">{`${label}: ${allLabel}`}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </NativeSelect>
  );
}

/** Checkbox bound to a boolean URL param (?param=1). */
export function ToggleFilter({ param, label }: { param: string; label: string }) {
  const { params, set } = useUrlState();
  return (
    <label className="flex h-9 items-center gap-2 rounded-md border px-3 text-sm">
      <input
        type="checkbox"
        className="size-4 accent-primary"
        checked={params.get(param) === '1'}
        onChange={(e) => {
          set({ [param]: e.target.checked ? '1' : null });
        }}
      />
      {label}
    </label>
  );
}

/** Active / Archived / All switch bound to ?status= */
export function StatusFilter() {
  return (
    <SelectFilter
      param="status"
      label="Status"
      allLabel="Active"
      options={[
        { value: 'archived', label: 'Archived' },
        { value: 'all', label: 'All' },
      ]}
    />
  );
}

/** CSV / Excel export of the current filtered view. */
export function ExportMenu({ href }: { href: string }) {
  const { params } = useUrlState();
  const qs = new URLSearchParams(params.toString());
  qs.delete('page');
  qs.delete('size');
  const url = (format: string) =>
    `${href}${href.includes('?') ? '&' : '?'}${qs.toString()}&format=${format}`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-9">
          <Download /> <span className="hidden sm:inline">Export</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <a href={url('xlsx')} download>
            Excel (.xlsx)
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={url('csv')} download>
            CSV
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
