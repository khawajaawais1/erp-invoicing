import { D, dec, type DecimalInput } from './money';

/** Thermal receipt paper widths (mm). MUST match save_document_settings (0025). */
export const RECEIPT_WIDTHS = ['80', '58'] as const;
export type ReceiptWidth = (typeof RECEIPT_WIDTHS)[number];

/** Sticker (label) sizes, width × height in mm. MUST match save_document_settings (0025). */
export const LABEL_SIZES = {
  '50x25': { w: 50, h: 25, label: '50 × 25 mm' },
  '38x25': { w: 38, h: 25, label: '38 × 25 mm' },
  '60x40': { w: 60, h: 40, label: '60 × 40 mm' },
} as const;
export type LabelSize = keyof typeof LABEL_SIZES;
export const LABEL_SIZE_KEYS = Object.keys(LABEL_SIZES) as LabelSize[];

/** PDF points per millimetre. */
export const PT_PER_MM = 72 / 25.4;

export const PRINT_FORMATS = ['a4', 'receipt', 'stickers'] as const;
export type PrintFormat = (typeof PRINT_FORMATS)[number];

/** Most stickers printed for one invoice (a guard against qty 10,000 → 10,000 pages). */
export const MAX_STICKERS = 500;

export interface StickerLine {
  name: string;
  sku: string;
  unit: string;
  qty: DecimalInput;
  /** Line total including added taxes. */
  total: DecimalInput;
}

export interface Sticker {
  name: string;
  sku: string;
  unit: string;
  /** Price of ONE selling unit, taxes included, 2 dp. */
  price: string;
}

/**
 * Stickers for an invoice: one per line, or one per unit sold (`perUnit`, whole units rounded
 * up), never more than MAX_STICKERS. The price is the line total ÷ quantity, so it already
 * includes the taxes the buyer paid.
 */
export function stickersFor(lines: readonly StickerLine[], perUnit: boolean): Sticker[] {
  const out: Sticker[] = [];
  for (const l of lines) {
    const qty = dec(l.qty);
    if (qty.lte(0)) continue;
    const price = dec(l.total).div(qty).toDecimalPlaces(2, D.ROUND_HALF_UP).toFixed(2);
    const copies = perUnit ? qty.toDecimalPlaces(0, D.ROUND_UP).toNumber() : 1;
    for (let i = 0; i < copies && out.length < MAX_STICKERS; i++)
      out.push({ name: l.name, sku: l.sku, unit: l.unit, price });
  }
  return out;
}
