import 'server-only';
import ExcelJS from 'exceljs';
import { toCsv } from '@erp/shared';

export type Cell = string | number | boolean | null | undefined;

/** Build a CSV or XLSX download response. */
export async function fileResponse(
  format: 'csv' | 'xlsx',
  baseName: string,
  headers: readonly string[],
  rows: readonly (readonly Cell[])[],
): Promise<Response> {
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `${baseName}-${stamp}.${format}`;
  const disposition = `attachment; filename="${filename}"`;
  if (format === 'csv') {
    return new Response(toCsv(headers, rows), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': disposition,
        'Cache-Control': 'no-store',
      },
    });
  }
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  addSheet(wb, baseName, headers, rows);
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': disposition,
      'Cache-Control': 'no-store',
    },
  });
}

export interface Sheet {
  name: string;
  headers: readonly string[];
  rows: readonly (readonly Cell[])[];
}

function addSheet(
  wb: ExcelJS.Workbook,
  name: string,
  headers: readonly string[],
  rows: readonly (readonly Cell[])[],
) {
  const ws = wb.addWorksheet(name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  ws.addRow([...headers]);
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  for (const r of rows) {
    // Neutralise formula injection in text cells.
    ws.addRow(
      r.map((c) =>
        typeof c === 'string' && /^[=+\-@]/.test(c) && !/^-?\d+(\.\d+)?$/.test(c)
          ? `'${c}`
          : (c ?? null),
      ),
    );
  }
  ws.columns.forEach((col, i) => {
    const h = headers[i] ?? '';
    col.width = Math.min(
      48,
      Math.max(10, h.length + 2, ...rows.slice(0, 200).map((r) => String(r[i] ?? '').length + 2)),
    );
  });
}

/** One .xlsx with several sheets (e.g. the monthly records pack). */
export async function workbookResponse(
  fileName: string,
  sheets: readonly Sheet[],
): Promise<Response> {
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  for (const sh of sheets) addSheet(wb, sh.name, sh.headers, sh.rows);
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${fileName}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
