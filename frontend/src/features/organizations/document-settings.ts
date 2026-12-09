import type { LabelSize, ReceiptWidth } from '@erp/shared';

/** Document defaults stored at organizations.settings.documents (plain module). */
export interface DocumentSettings {
  saleTerms: string | null;
  quotationTerms: string | null;
  saleNotes: string | null;
  footer: string | null;
  bankDetails: string | null;
  receiptWidth: ReceiptWidth;
  labelSize: LabelSize;
}

export function documentSettings(settings: unknown): DocumentSettings {
  const d: Record<string, unknown> =
    (settings as { documents?: Record<string, unknown> } | null)?.documents ?? {};
  const s = (k: string): string | null => {
    const v = d[k];
    return typeof v === 'string' && v ? v : null;
  };
  return {
    saleTerms: s('saleTerms'),
    quotationTerms: s('quotationTerms'),
    saleNotes: s('saleNotes'),
    footer: s('footer'),
    bankDetails: s('bankDetails'),
    receiptWidth: d.receiptWidth === '58' ? '58' : '80',
    labelSize: d.labelSize === '38x25' || d.labelSize === '60x40' ? d.labelSize : '50x25',
  };
}
