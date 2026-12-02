import 'server-only';
import ExcelJS from 'exceljs';
import Papa from 'papaparse';

export type RawRecord = Record<string, string>;

/** Turn an exceljs cell value into plain text (rich text, formulas, dates, hyperlinks). */
function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('result' in v) return cellText(v.result);
    if ('text' in v) return v.text;
    if ('error' in v) return '';
  }
  return '';
}

/** Parse the first worksheet (header in row 1) or a CSV file into records. */
export async function parseSpreadsheet(file: File): Promise<RawRecord[]> {
  const name = file.name.toLowerCase();
  const buf = await file.arrayBuffer();
  if (name.endsWith('.csv') || file.type === 'text/csv') {
    const text = new TextDecoder('utf-8').decode(buf).replace(/^﻿/, '');
    const parsed = Papa.parse<RawRecord>(text, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim(),
    });
    return parsed.data;
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const headers: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col] = cellText(cell.value).trim();
  });
  const out: RawRecord[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const rec: RawRecord = {};
    headers.forEach((h, col) => {
      if (h) rec[h] = cellText(row.getCell(col).value).trim();
    });
    if (Object.values(rec).some(Boolean)) out.push(rec);
  });
  return out;
}
