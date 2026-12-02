'use client';
import { MOVEMENT_LABELS, type MovementType } from '@erp/shared';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Can } from '@/components/shared/can';
import { useCan, useOrgFormat } from '@/components/shared/org-context';
import { StockDialog, type WarehouseOption } from '@/features/inventory/components/stock-dialogs';
import type { ProductSearchResult } from '../actions';

export function ProductStockPanel({
  product,
  baseCode,
  levels,
  movements,
  warehouses,
  avgCost,
  trackInventory,
}: {
  product: ProductSearchResult;
  baseCode: string;
  levels: { warehouse_id: string; warehouse_name: string; qty: number; value: number }[];
  movements: {
    id: string;
    movement_type: string;
    qty: number;
    unit_cost: number | null;
    movement_date: string;
    reason: string | null;
    warehouse_code: string;
    created_by_name: string | null;
  }[];
  warehouses: WarehouseOption[];
  avgCost: number;
  trackInventory: boolean;
}) {
  const fmt = useOrgFormat();
  const canCost = useCan('stock.viewCost');
  const total = levels.reduce((s, l) => s + l.qty, 0);

  if (!trackInventory) {
    return <p className="text-sm text-muted-foreground">Stock is not tracked for this product.</p>;
  }

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1.5">
            <CardTitle>Stock by warehouse</CardTitle>
            <CardDescription>
              {fmt.qty(total, baseCode)} on hand
              {canCost && ` · average cost ${fmt.money(avgCost)} per ${baseCode}`}
            </CardDescription>
          </div>
          <Can capability="stock.adjust">
            <div className="flex flex-wrap gap-2">
              <StockDialog mode="opening" warehouses={warehouses} product={product} />
              <StockDialog mode="adjust" warehouses={warehouses} product={product} />
              <StockDialog mode="transfer" warehouses={warehouses} product={product} />
            </div>
          </Can>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Warehouse</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                {canCost && <TableHead className="text-right">Value</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {levels.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                    No stock recorded yet. Start with opening stock.
                  </TableCell>
                </TableRow>
              ) : (
                levels.map((l) => (
                  <TableRow key={l.warehouse_id}>
                    <TableCell>{l.warehouse_name}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {fmt.qty(l.qty, baseCode)}
                    </TableCell>
                    {canCost && (
                      <TableCell className="text-right tabular-nums">
                        {fmt.amount(l.value)}
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Recent movements</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="hidden sm:table-cell">Warehouse</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                {canCost && (
                  <TableHead className="hidden text-right md:table-cell">
                    Cost / {baseCode}
                  </TableHead>
                )}
                <TableHead className="hidden lg:table-cell">Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    No movements yet.
                  </TableCell>
                </TableRow>
              ) : (
                movements.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="whitespace-nowrap">{fmt.date(m.movement_date)}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {MOVEMENT_LABELS[m.movement_type as MovementType]}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{m.warehouse_code}</TableCell>
                    <TableCell
                      className={`text-right tabular-nums ${m.qty < 0 ? 'text-destructive' : ''}`}
                    >
                      {m.qty > 0 ? '+' : ''}
                      {fmt.qty(m.qty)}
                    </TableCell>
                    {canCost && (
                      <TableCell className="hidden text-right tabular-nums md:table-cell">
                        {fmt.amount(m.unit_cost)}
                      </TableCell>
                    )}
                    <TableCell className="hidden text-muted-foreground lg:table-cell">
                      {m.reason ?? '—'}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
