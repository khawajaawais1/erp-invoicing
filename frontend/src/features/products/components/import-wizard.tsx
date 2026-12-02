'use client';
import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import type { ImportPreview } from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/native-select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useOrg } from '@/components/shared/org-context';
import { SubmitButton } from '@/components/shared/submit-button';
import { cn } from '@/lib/utils';
import { commitProductImport, previewProductImport } from '../import-actions';

const SHOWN = 200;

export function ImportWizard({
  warehouses,
}: {
  warehouses: { id: string; name: string; is_default: boolean }[];
}) {
  const { org } = useOrg();
  const [file, setFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<ImportPreview | null>(null);
  const [errorsOnly, setErrorsOnly] = React.useState(false);
  const [warehouseId, setWarehouseId] = React.useState(
    warehouses.find((w) => w.is_default)?.id ?? '',
  );
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<{
    created: number;
    updated: number;
    openingMovements: number;
  } | null>(null);
  const [pending, startTransition] = React.useTransition();

  const analyse = (f: File) => {
    setFile(f);
    setError(null);
    setPreview(null);
    setResult(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set('organizationId', org.id);
      fd.set('file', f);
      const res = await previewProductImport(fd);
      if (!res.ok) {
        setError(res.error.fieldErrors?.file?.[0] ?? res.error.message);
        return;
      }
      setPreview(res.data);
    });
  };

  const commit = () => {
    if (!preview) return;
    startTransition(async () => {
      const rows = preview.rows.filter((r) => r.errors.length === 0).map((r) => r.data);
      const res = await commitProductImport({
        organizationId: org.id,
        rows,
        ...(warehouseId && { warehouseId }),
      });
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      setResult(res.data);
      setPreview(null);
    });
  };

  const hasOpening =
    preview?.rows.some((r) => r.data.opening_qty && Number(r.data.opening_qty) > 0) ?? false;
  const rows = (preview?.rows ?? []).filter((r) => !errorsOnly || r.errors.length > 0);

  if (result) {
    return (
      <Card>
        <CardHeader>
          <CheckCircle2 className="mb-2 size-7 text-success" aria-hidden />
          <CardTitle>Import complete</CardTitle>
          <CardDescription>
            {result.created} created · {result.updated} updated · {result.openingMovements} opening
            stock entries
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button asChild>
            <Link href={`/${org.slug}/products`}>View products</Link>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setResult(null);
              setFile(null);
            }}
          >
            Import another file
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>1. Prepare your file</CardTitle>
          <CardDescription>
            Excel (.xlsx) or CSV, first row = column headers, up to 5,000 rows. Common header names
            are recognised (e.g. &quot;Item Code&quot;, &quot;Product Name&quot;, &quot;UOM&quot;,
            &quot;Cost Price&quot;). Existing SKUs are updated.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <a href={`/api/export/template?org=${org.id}&format=xlsx`} download>
              <Download /> Excel template
            </a>
          </Button>
          <Button asChild variant="outline">
            <a href={`/api/export/template?org=${org.id}&format=csv`} download>
              <Download /> CSV template
            </a>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. Upload and check</CardTitle>
          <CardDescription>
            Nothing is saved until you confirm. HS codes must exist in Master data; categories and
            brands are created automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <label
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center hover:bg-muted/50',
              pending && 'pointer-events-none opacity-60',
            )}
            onDragOver={(e) => {
              e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f) analyse(f);
            }}
          >
            <FileSpreadsheet className="size-8 text-muted-foreground" aria-hidden />
            <span className="font-medium">
              {file ? file.name : 'Drop a file here or click to choose'}
            </span>
            <span className="text-xs text-muted-foreground">.xlsx or .csv, max 5 MB</span>
            <input
              type="file"
              accept=".csv,.xlsx"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) analyse(f);
                e.target.value = '';
              }}
            />
          </label>
          {pending && !preview && (
            <p className="text-sm text-muted-foreground" aria-live="polite">
              Reading file…
            </p>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertTriangle />
              <div>{error}</div>
            </Alert>
          )}

          {preview && (
            <>
              {preview.missingRequired.length > 0 && (
                <Alert variant="destructive">
                  <AlertTriangle />
                  <div>Missing required columns: {preview.missingRequired.join(', ')}</div>
                </Alert>
              )}
              {preview.unknownHeaders.length > 0 && (
                <Alert>
                  <AlertTriangle />
                  <div>Ignored columns: {preview.unknownHeaders.join(', ')}</div>
                </Alert>
              )}
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Badge variant="success">{preview.validCount} ready</Badge>
                {preview.errorCount > 0 && (
                  <Badge variant="destructive">{preview.errorCount} with errors</Badge>
                )}
                <span className="text-muted-foreground">
                  {preview.rows.filter((r) => r.action === 'update').length} existing SKUs will be
                  updated
                </span>
                <label className="ml-auto flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={errorsOnly}
                    onChange={(e) => {
                      setErrorsOnly(e.target.checked);
                    }}
                  />
                  Show rows with errors only
                </label>
              </div>
              <div className="max-h-[28rem] overflow-auto rounded-lg border">
                <Table>
                  <TableHeader className="sticky top-0 bg-card">
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Row</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Unit</TableHead>
                      <TableHead className="text-right">Sale</TableHead>
                      <TableHead className="text-right">Cost</TableHead>
                      <TableHead>Packaging</TableHead>
                      <TableHead className="text-right">Opening</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.slice(0, SHOWN).map((r) => (
                      <TableRow
                        key={r.rowNumber}
                        className={r.errors.length ? 'bg-destructive/5' : undefined}
                      >
                        <TableCell className="text-muted-foreground tabular-nums">
                          {r.rowNumber + 1}
                        </TableCell>
                        <TableCell className="font-mono text-xs">{r.data.sku ?? '—'}</TableCell>
                        <TableCell>{r.data.name ?? '—'}</TableCell>
                        <TableCell>{r.data.base_unit ?? '—'}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.data.sale_rate ?? '—'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.data.purchase_rate ?? '—'}
                        </TableCell>
                        <TableCell>
                          {r.data.pack_unit
                            ? `${r.data.pack_unit} = ${r.data.pack_factor ?? '?'}`
                            : '—'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.data.opening_qty ?? '—'}
                        </TableCell>
                        <TableCell>
                          {r.errors.length ? (
                            <span className="text-xs text-destructive">{r.errors.join('; ')}</span>
                          ) : (
                            <Badge variant={r.action === 'update' ? 'secondary' : 'success'}>
                              {r.action === 'update' ? 'Update' : 'New'}
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {rows.length > SHOWN && (
                <p className="text-xs text-muted-foreground">
                  Showing the first {SHOWN} of {rows.length} rows.
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {preview && preview.missingRequired.length === 0 && preview.validCount > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>3. Import</CardTitle>
            <CardDescription>
              {preview.errorCount > 0
                ? `${String(preview.errorCount)} rows with errors will be skipped. Fix them in your file and re-import later if needed.`
                : 'All rows are valid.'}{' '}
              The import is all-or-nothing: if anything fails, nothing is saved.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-end gap-3">
            {hasOpening && (
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Opening stock goes to</span>
                <NativeSelect
                  className="w-56"
                  value={warehouseId}
                  onChange={(e) => {
                    setWarehouseId(e.target.value);
                  }}
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            )}
            <form action={commit}>
              <SubmitButton pending={pending}>
                <Upload /> Import {preview.validCount} products
              </SubmitButton>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
