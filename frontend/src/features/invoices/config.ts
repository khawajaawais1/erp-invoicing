import type { InvoiceKind } from '@erp/shared';

/** URL sections and the document kinds they show. Plain module (server + client). */
export type InvoiceSection = 'sales' | 'purchases' | 'quotations';

export interface SectionConfig {
  section: InvoiceSection;
  title: string;
  /** Kind created by "New". */
  kind: InvoiceKind;
  /** Kinds listed, as tabs. */
  tabs: { key: InvoiceKind; label: string }[];
  partyRole: 'customer' | 'supplier';
  newLabel: string;
  description: string;
}

export const SECTIONS: Record<InvoiceSection, SectionConfig> = {
  sales: {
    section: 'sales',
    title: 'Sales invoices',
    kind: 'sale',
    tabs: [
      { key: 'sale', label: 'Invoices' },
      { key: 'credit_note', label: 'Credit notes' },
    ],
    partyRole: 'customer',
    newLabel: 'New invoice',
    description:
      'Posted invoices are numbered, move stock and can only be reversed with a credit note.',
  },
  purchases: {
    section: 'purchases',
    title: 'Purchases',
    kind: 'purchase',
    tabs: [
      { key: 'purchase', label: 'Purchase invoices' },
      { key: 'debit_note', label: 'Debit notes' },
    ],
    partyRole: 'supplier',
    newLabel: 'New purchase',
    description: 'Supplier invoices add stock at their cost excluding sales tax.',
  },
  quotations: {
    section: 'quotations',
    title: 'Quotations',
    kind: 'quotation',
    tabs: [{ key: 'quotation', label: 'Quotations' }],
    partyRole: 'customer',
    newLabel: 'New quotation',
    description: 'Quotes never move stock. Convert an accepted quote into an invoice in one click.',
  },
};

export function sectionOf(kind: InvoiceKind): InvoiceSection {
  return kind === 'purchase' || kind === 'debit_note'
    ? 'purchases'
    : kind === 'quotation'
      ? 'quotations'
      : 'sales';
}
