/** Document defaults stored at organizations.settings.documents (plain module). */
export interface DocumentSettings {
  saleTerms: string | null;
  quotationTerms: string | null;
  saleNotes: string | null;
  footer: string | null;
  bankDetails: string | null;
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
  };
}
