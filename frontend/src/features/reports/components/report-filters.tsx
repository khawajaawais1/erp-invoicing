'use client';
import * as React from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Download, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { PRESET_LABELS, type Preset } from '../period';

export interface ExtraSelect {
  param: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
}

/**
 * Filter bar for reports: period preset or custom dates, extra selects, export and print.
 * Everything lives in the URL so a report can be bookmarked or shared. Changes do a full page
 * navigation (see go()).
 */
export function ReportFilters({
  preset,
  from,
  to,
  mode = 'range',
  extras = [],
  exportHref,
}: {
  preset?: Preset;
  from?: string;
  to?: string;
  /** 'range': from–to; 'asof': a single date (uses ?asOf); 'none': no dates. */
  mode?: 'range' | 'asof' | 'none';
  extras?: ExtraSelect[];
  /** Base export URL; ?format= is appended. */
  exportHref?: string;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const go = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    // A plain navigation: report pages are server-rendered and this always lands,
    // unlike soft navigation, which occasionally dropped a filter change under load.
    window.location.assign(`${pathname}?${next.toString()}`);
  };

  return (
    <div className="mb-4 flex flex-wrap items-end gap-3 print:hidden">
      {mode === 'range' && (
        <>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">Period</span>
            <NativeSelect
              aria-label="Period"
              value={preset ?? 'month'}
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'custom') go({ preset: null, from: from ?? null, to: to ?? null });
                else go({ preset: v, from: null, to: null });
              }}
              className="w-48"
            >
              {Object.entries(PRESET_LABELS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
              <option value="custom">Custom dates</option>
            </NativeSelect>
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">From</span>
            <Input
              type="date"
              aria-label="From"
              className="w-40"
              value={from ?? ''}
              onChange={(e) => {
                go({ preset: null, from: e.target.value, to: to ?? e.target.value });
              }}
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">To</span>
            <Input
              type="date"
              aria-label="To"
              className="w-40"
              value={to ?? ''}
              onChange={(e) => {
                go({ preset: null, to: e.target.value, from: from ?? e.target.value });
              }}
            />
          </label>
        </>
      )}
      {mode === 'asof' && (
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">As of</span>
          <Input
            type="date"
            aria-label="As of"
            className="w-40"
            value={from ?? ''}
            onChange={(e) => {
              go({ asOf: e.target.value });
            }}
          />
        </label>
      )}
      {extras.map((x) => (
        <label key={x.param} className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{x.label}</span>
          <NativeSelect
            aria-label={x.label}
            value={x.value}
            onChange={(e) => {
              go({ [x.param]: e.target.value });
            }}
            className="w-48"
          >
            {x.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </label>
      ))}
      <div className="ml-auto flex gap-2">
        {exportHref && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <Download /> Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <a href={`${exportHref}&format=xlsx`}>Excel (.xlsx)</a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={`${exportHref}&format=csv`}>CSV</a>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Button
          variant="outline"
          onClick={() => {
            window.print();
          }}
        >
          <Printer /> Print
        </Button>
      </div>
    </div>
  );
}
