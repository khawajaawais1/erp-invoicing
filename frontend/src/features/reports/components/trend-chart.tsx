'use client';
import * as React from 'react';

export interface TrendPoint {
  month: string; // YYYY-MM-01
  sales: number;
  purchases: number;
  received: number;
}

const SERIES = [
  { key: 'sales', label: 'Sales', color: 'var(--series-1)' },
  { key: 'purchases', label: 'Purchases', color: 'var(--series-2)' },
] as const;

const W = 720;
const H = 240;
const PAD = { top: 12, right: 8, bottom: 26, left: 56 };
const GAP = 2; // surface gap between paired columns

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/**
 * 12-month sales vs purchases (value excl. tax, net of returns). Grouped columns from a
 * single baseline, recessive grid, hover/focus tooltip per month, legend, and a table view.
 */
export function TrendChart({
  data,
  locale,
  currency,
}: {
  data: TrendPoint[];
  locale: string;
  currency: string;
}) {
  const [active, setActive] = React.useState<number | null>(null);
  const [table, setTable] = React.useState(false);
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const full = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  });
  const monthFmt = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  const monthYear = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const label = (m: string) => monthFmt.format(new Date(`${m}T00:00:00Z`));

  const max = niceMax(Math.max(0, ...data.flatMap((d) => [d.sales, d.purchases])));
  const min = Math.min(0, ...data.flatMap((d) => [d.sales, d.purchases]));
  const lo = min < 0 ? -niceMax(-min) : 0;
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + ((max - v) / (max - lo)) * plotH;
  const band = plotW / Math.max(data.length, 1);
  const barW = Math.min(18, (band * 0.7 - GAP) / 2);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => lo + (max - lo) * t);

  const bar = (x: number, v: number) => {
    const y0 = y(0);
    const y1 = y(v);
    const top = Math.min(y0, y1);
    const h = Math.max(Math.abs(y1 - y0), v === 0 ? 0 : 1);
    const r = Math.min(4, h, barW / 2);
    // rounded data-end, square at the baseline
    return v >= 0
      ? `M${x},${y0} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${y0} Z`
      : `M${x},${y0} V${top + h - r} Q${x},${top + h} ${x + r},${top + h} H${x + barW - r} Q${x + barW},${top + h} ${x + barW},${top + h - r} V${y0} Z`;
  };

  const a = active !== null ? data[active] : undefined;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-sm">
        {SERIES.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-2 text-muted-foreground">
            <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />
            {s.label}
          </span>
        ))}
        <button
          type="button"
          className="ml-auto text-xs text-primary hover:underline"
          onClick={() => {
            setTable((t) => !t);
          }}
        >
          {table ? 'Show chart' : 'Show as table'}
        </button>
      </div>

      {table ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label="Monthly sales and purchases">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-1.5 font-medium">Month</th>
                <th className="py-1.5 text-right font-medium">Sales</th>
                <th className="py-1.5 text-right font-medium">Purchases</th>
                <th className="py-1.5 text-right font-medium">Cash received</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.month} className="border-b last:border-0">
                  <td className="py-1.5">{monthYear.format(new Date(`${d.month}T00:00:00Z`))}</td>
                  <td className="py-1.5 text-right tabular-nums">{full.format(d.sales)}</td>
                  <td className="py-1.5 text-right tabular-nums">{full.format(d.purchases)}</td>
                  <td className="py-1.5 text-right tabular-nums">{full.format(d.received)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${String(W)} ${String(H)}`}
            className="h-auto w-full"
            role="img"
            aria-label="Sales and purchases, last 12 months"
          >
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={PAD.left}
                  x2={W - PAD.right}
                  y1={y(t)}
                  y2={y(t)}
                  stroke="currentColor"
                  className="text-border"
                  strokeWidth={t === 0 ? 1 : 0.5}
                />
                <text
                  x={PAD.left - 8}
                  y={y(t)}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-muted-foreground"
                  fontSize={11}
                >
                  {compact.format(t)}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const cx = PAD.left + band * i + band / 2;
              const x0 = cx - barW - GAP / 2;
              return (
                <g key={d.month}>
                  {active === i && (
                    <rect
                      x={PAD.left + band * i}
                      y={PAD.top}
                      width={band}
                      height={plotH}
                      className="fill-muted"
                      opacity={0.6}
                    />
                  )}
                  <path d={bar(x0, d.sales)} fill="var(--series-1)" />
                  <path d={bar(x0 + barW + GAP, d.purchases)} fill="var(--series-2)" />
                  <text
                    x={cx}
                    y={H - 8}
                    textAnchor="middle"
                    className="fill-muted-foreground"
                    fontSize={11}
                  >
                    {label(d.month)}
                  </text>
                  {/* hit target: the whole month band, larger than the marks */}
                  <rect
                    x={PAD.left + band * i}
                    y={PAD.top}
                    width={band}
                    height={plotH + PAD.bottom}
                    fill="transparent"
                    role="img"
                    tabIndex={0}
                    aria-label={`${monthYear.format(new Date(`${d.month}T00:00:00Z`))}: sales ${full.format(d.sales)}, purchases ${full.format(d.purchases)}`}
                    onMouseEnter={() => {
                      setActive(i);
                    }}
                    onMouseLeave={() => {
                      setActive(null);
                    }}
                    onFocus={() => {
                      setActive(i);
                    }}
                    onBlur={() => {
                      setActive(null);
                    }}
                  />
                </g>
              );
            })}
          </svg>
          {a && active !== null && (
            <div
              role="tooltip"
              className="pointer-events-none absolute top-2 z-10 min-w-44 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
              style={{
                left: `${String(((PAD.left + band * active + band / 2) / W) * 100)}%`,
                transform:
                  active > data.length / 2 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
              }}
            >
              <div className="mb-1 font-medium">
                {monthYear.format(new Date(`${a.month}T00:00:00Z`))}
              </div>
              {SERIES.map((s) => (
                <div key={s.key} className="flex items-center justify-between gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="size-2 rounded-sm"
                      style={{ background: s.color }}
                      aria-hidden
                    />
                    {s.label}
                  </span>
                  <span className="tabular-nums">{full.format(a[s.key])}</span>
                </div>
              ))}
              <div className="mt-1 flex justify-between gap-4 border-t pt-1 text-muted-foreground">
                <span>Cash received</span>
                <span className="tabular-nums">{full.format(a.received)}</span>
              </div>
            </div>
          )}
        </div>
      )}
      <p className="mt-2 text-xs text-muted-foreground">Value excluding tax, net of returns.</p>
    </div>
  );
}
