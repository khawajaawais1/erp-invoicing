import { dec, type DecimalInput } from './money';

/**
 * FBR Digital Invoicing (PRAL DI API v1.12) payload builder. Pure: no I/O.
 * Only sales-side documents are reported: a sale → "Sale Invoice"; our sales credit
 * note (a reduction of an earlier sale) → FBR "Debit Note" referencing the original
 * invoice's FBR number. Purchases are reported by the supplier, not by us.
 */
export const FBR_URLS = {
  sandbox: {
    post: 'https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata_sb',
    validate: 'https://gw.fbr.gov.pk/di_data/v1/di/validateinvoicedata_sb',
  },
  production: {
    post: 'https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata',
    validate: 'https://gw.fbr.gov.pk/di_data/v1/di/validateinvoicedata',
  },
} as const;
export type FbrEnvironment = keyof typeof FBR_URLS;

/** Common sandbox scenarios (FBR assigns the set each taxpayer must pass). */
export const FBR_SCENARIOS = [
  { id: 'SN001', label: 'SN001 · Standard rate to registered buyer' },
  { id: 'SN002', label: 'SN002 · Standard rate to unregistered buyer' },
  { id: 'SN005', label: 'SN005 · Reduced rate' },
  { id: 'SN006', label: 'SN006 · Exempt goods' },
  { id: 'SN007', label: 'SN007 · Zero-rated goods' },
] as const;

/** Our unit codes → FBR UoM descriptions (reference API 5.6). HS-code UoM wins when set. */
export const FBR_UOM: Readonly<Record<string, string>> = {
  l: 'Litre',
  ltr: 'Litre',
  litre: 'Litre',
  kg: 'KG',
  g: 'Gram',
  mt: 'MT',
  ton: 'MT',
  pcs: 'Numbers, pieces, units',
  pc: 'Numbers, pieces, units',
  no: 'Numbers, pieces, units',
  unit: 'Numbers, pieces, units',
  m: 'Meter',
  m2: 'Square Metre',
  m3: 'Cubic Metre',
  gal: 'Gallon',
  set: 'SET',
  pair: 'Pair',
  dozen: 'Dozen',
};

export interface FbrLineTax {
  code: string;
  kind: string;
  treatment: string;
  rate: DecimalInput | null;
  amount: DecimalInput;
  isExempt?: boolean;
}

export interface FbrInvoiceInput {
  kind: 'sale' | 'credit_note';
  number: string;
  docDate: string;
  seller: { ntnCnic: string | null; name: string; province: string | null; address: string | null };
  buyer: {
    ntnCnic: string | null;
    name: string;
    province: string | null;
    address: string | null;
    registered: boolean;
  };
  /** FBR invoice number of the original sale (credit notes only). */
  originalFbrNumber?: string | null;
  /** Sandbox only. */
  scenarioId?: string | null;
  lines: {
    hsCode: string | null;
    description: string;
    hsUom: string | null;
    baseUnitCode: string | null;
    qtyBase: DecimalInput;
    value: DecimalInput;
    discount: DecimalInput;
    taxes: FbrLineTax[];
  }[];
}

export interface FbrItem {
  hsCode: string;
  productDescription: string;
  rate: string;
  uoM: string;
  quantity: number;
  totalValues: number;
  valueSalesExcludingST: number;
  fixedNotifiedValueOrRetailPrice: number;
  salesTaxApplicable: number;
  salesTaxWithheldAtSource: number;
  extraTax: number | '';
  furtherTax: number;
  sroScheduleNo: string;
  fedPayable: number;
  discount: number;
  saleType: string;
  sroItemSerialNo: string;
}

export interface FbrPayload {
  invoiceType: 'Sale Invoice' | 'Debit Note';
  invoiceDate: string;
  sellerNTNCNIC: string;
  sellerBusinessName: string;
  sellerProvince: string;
  sellerAddress: string;
  buyerNTNCNIC: string;
  buyerBusinessName: string;
  buyerProvince: string;
  buyerAddress: string;
  buyerRegistrationType: 'Registered' | 'Unregistered';
  invoiceRefNo: string;
  scenarioId?: string;
  items: FbrItem[];
}

// Serialisation boundary only: FBR's JSON takes numbers. All arithmetic stays in decimal.js.
const n2 = (v: DecimalInput) => Number(dec(v).toFixed(2));
const n4 = (v: DecimalInput) => Number(dec(v).toDecimalPlaces(4).toString());
const digits = (s: string | null) => (s ?? '').replace(/\D/g, '');

/** Builds the payload and lists what is missing. Submit only when `problems` is empty. */
export function buildFbrPayload(input: FbrInvoiceInput): {
  payload: FbrPayload;
  problems: string[];
} {
  const problems: string[] = [];
  const sellerId = digits(input.seller.ntnCnic);
  if (!sellerId) problems.push('Your organization NTN is missing (Settings → Organization).');
  if (!input.seller.province)
    problems.push('Your organization province is missing (Settings → Organization).');
  if (!input.seller.address)
    problems.push('Your organization address is missing (Settings → Organization).');
  if (input.buyer.registered && !digits(input.buyer.ntnCnic))
    problems.push(`Buyer ${input.buyer.name} is registered but has no NTN.`);
  if (!input.buyer.province) problems.push(`Buyer ${input.buyer.name} has no province.`);
  if (input.kind === 'credit_note' && !input.originalFbrNumber) {
    problems.push('The original invoice has not been accepted by FBR yet; submit it first.');
  }

  const items: FbrItem[] = input.lines.map((l, i) => {
    const row = `Line ${String(i + 1)}`;
    if (!l.hsCode) problems.push(`${row} (${l.description}) has no HS code.`);
    const uom = l.hsUom || (l.baseUnitCode ? FBR_UOM[l.baseUnitCode.toLowerCase()] : undefined);
    if (!uom)
      problems.push(
        `${row} (${l.description}): no FBR unit of measure for "${l.baseUnitCode ?? '?'}". Set the UoM on its HS code.`,
      );

    const sum = (pred: (t: FbrLineTax) => boolean) =>
      l.taxes.filter(pred).reduce((s, t) => s.plus(t.amount), dec(0));
    const st = l.taxes.find((t) => t.code === 'ST');
    const salesTax = sum((t) => t.code === 'ST' && t.treatment !== 'withheld');
    const further = sum((t) => t.code === 'FT');
    const fed = sum((t) => t.code === 'FED');
    const extra = sum((t) => t.code === 'ET');
    const withheld = sum((t) => t.treatment === 'withheld');

    const exempt = !st || st.isExempt === true;
    const zero = !exempt && st.rate !== null && dec(st.rate).eq(0);
    const rate = exempt ? 'Exempt' : st.rate !== null ? `${dec(st.rate).toString()}%` : 'Exempt';
    const saleType = exempt
      ? 'Exempt goods'
      : zero
        ? 'Goods at zero-rate'
        : 'Goods at standard rate (default)';
    const total = dec(l.value).plus(salesTax).plus(further).plus(fed).plus(extra);

    return {
      hsCode: l.hsCode ?? '',
      productDescription: l.description.slice(0, 500),
      rate,
      uoM: uom ?? '',
      quantity: n4(l.qtyBase),
      totalValues: n2(total),
      valueSalesExcludingST: n2(l.value),
      fixedNotifiedValueOrRetailPrice: 0,
      salesTaxApplicable: n2(salesTax),
      salesTaxWithheldAtSource: n2(withheld),
      extraTax: extra.gt(0) ? n2(extra) : '',
      furtherTax: n2(further),
      sroScheduleNo: '',
      fedPayable: n2(fed),
      discount: n2(l.discount),
      saleType,
      sroItemSerialNo: '',
    };
  });
  if (items.length === 0) problems.push('The document has no lines.');

  const payload: FbrPayload = {
    invoiceType: input.kind === 'sale' ? 'Sale Invoice' : 'Debit Note',
    invoiceDate: input.docDate,
    sellerNTNCNIC: sellerId,
    sellerBusinessName: input.seller.name,
    sellerProvince: input.seller.province ?? '',
    sellerAddress: input.seller.address ?? '',
    buyerNTNCNIC: digits(input.buyer.ntnCnic),
    buyerBusinessName: input.buyer.name,
    buyerProvince: input.buyer.province ?? '',
    buyerAddress: input.buyer.address ?? '',
    buyerRegistrationType: input.buyer.registered ? 'Registered' : 'Unregistered',
    invoiceRefNo: input.kind === 'credit_note' ? (input.originalFbrNumber ?? '') : '',
    ...(input.scenarioId && { scenarioId: input.scenarioId }),
    items,
  };
  return { payload, problems };
}

export interface FbrResult {
  ok: boolean;
  fbrInvoiceNumber: string | null;
  errors: string[];
}

/** Interprets a DI API response. Item-level errors count even when the top-level code is "00". */
export function parseFbrResponse(body: unknown): FbrResult {
  const b = (body ?? {}) as {
    invoiceNumber?: string;
    validationResponse?: {
      statusCode?: string;
      error?: string;
      errorCode?: string;
      invoiceStatuses?:
        { itemSNo?: string; statusCode?: string; errorCode?: string; error?: string }[] | null;
    };
  };
  const v = b.validationResponse;
  const errors: string[] = [];
  if (!v) errors.push('Unexpected response from FBR.');
  else {
    if (v.statusCode !== '00')
      errors.push(`${v.errorCode ? `[${v.errorCode}] ` : ''}${v.error || 'Invoice rejected'}`);
    for (const s of v.invoiceStatuses ?? []) {
      if (s.statusCode && s.statusCode !== '00') {
        errors.push(
          `Item ${s.itemSNo ?? '?'}: ${s.errorCode ? `[${s.errorCode}] ` : ''}${s.error ?? 'rejected'}`,
        );
      }
    }
  }
  const ok = errors.length === 0;
  return { ok, fbrInvoiceNumber: ok ? (b.invoiceNumber ?? null) : null, errors };
}
