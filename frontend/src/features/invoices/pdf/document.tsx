import 'server-only';
/* eslint-disable jsx-a11y/alt-text -- react-pdf <Image> renders into a PDF and has no alt prop */
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { InvoiceKind } from '@erp/shared';
import type { InvoicePrintData } from './data';

const TITLES: Record<InvoiceKind, string> = {
  sale: 'SALES TAX INVOICE',
  purchase: 'PURCHASE INVOICE',
  quotation: 'QUOTATION',
  credit_note: 'CREDIT NOTE',
  debit_note: 'DEBIT NOTE',
};

const ink = '#111827';
const muted = '#6b7280';
const line = '#d1d5db';
const accent = '#1e3a8a';

const s = StyleSheet.create({
  page: { padding: 32, fontSize: 8.5, fontFamily: 'Helvetica', color: ink },
  row: { flexDirection: 'row' },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  h1: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: accent },
  org: { fontSize: 12, fontFamily: 'Helvetica-Bold' },
  small: { fontSize: 7.5, color: muted },
  label: { fontSize: 7, color: muted, textTransform: 'uppercase', marginBottom: 2 },
  bold: { fontFamily: 'Helvetica-Bold' },
  box: { borderWidth: 0.75, borderColor: line, borderRadius: 3, padding: 8 },
  th: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 7.5,
    color: muted,
    paddingVertical: 4,
    paddingHorizontal: 3,
  },
  td: { paddingVertical: 4, paddingHorizontal: 3 },
  tr: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: line },
  right: { textAlign: 'right' },
  watermark: {
    position: 'absolute',
    top: 330,
    left: 90,
    fontSize: 90,
    color: '#ef4444',
    opacity: 0.12,
    transform: 'rotate(-30deg)',
    fontFamily: 'Helvetica-Bold',
  },
});

const COLS = [
  { k: 'no', w: '4%', t: '#' },
  { k: 'item', w: '29%', t: 'Description' },
  { k: 'hs', w: '9%', t: 'HS code' },
  { k: 'qty', w: '9%', t: 'Qty', r: true },
  { k: 'rate', w: '10%', t: 'Rate', r: true },
  { k: 'value', w: '11%', t: 'Value excl. tax', r: true },
  { k: 'tax', w: '15%', t: 'Taxes', r: true },
  { k: 'total', w: '13%', t: 'Total', r: true },
] as const;

export function InvoicePdf({
  d,
  qr,
  fbrLogo,
}: {
  d: InvoicePrintData;
  qr: string;
  fbrLogo: string | null;
}) {
  const nf = new Intl.NumberFormat(d.org.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const qf = new Intl.NumberFormat(d.org.locale, { maximumFractionDigits: 6 });
  const df = new Intl.DateTimeFormat(d.org.locale, {
    dateStyle: 'medium',
    timeZone: d.org.timezone,
  });
  const date = (v: string | null) => (v ? df.format(new Date(`${v}T12:00:00Z`)) : '-');
  const amt = (v: number | string) => nf.format(Number(v));
  const inv = d.invoice;
  const isSaleSide = inv.kind === 'sale' || inv.kind === 'quotation' || inv.kind === 'credit_note';
  const watermark =
    inv.status === 'draft' ? 'DRAFT' : inv.status === 'cancelled' ? 'CANCELLED' : null;

  return (
    <Document
      title={`${TITLES[inv.kind]} ${inv.number ?? 'DRAFT'}`}
      author={d.org.name}
      creator="Digital Invoicing"
    >
      <Page size="A4" style={s.page}>
        {watermark && (
          <Text style={s.watermark} fixed>
            {watermark}
          </Text>
        )}

        {/* header */}
        <View style={[s.between, { marginBottom: 14 }]}>
          <View style={[s.row, { gap: 10, maxWidth: '62%' }]}>
            {d.org.logo && (
              <Image src={d.org.logo} style={{ width: 54, height: 54, objectFit: 'contain' }} />
            )}
            <View>
              <Text style={s.org}>{d.org.legalName || d.org.name}</Text>
              {d.org.address && <Text style={s.small}>{d.org.address}</Text>}
              <Text style={s.small}>
                {[d.org.ntn && `NTN ${d.org.ntn}`, d.org.strn && `STRN ${d.org.strn}`]
                  .filter(Boolean)
                  .join('   ')}
              </Text>
              <Text style={s.small}>{[d.org.phone, d.org.email].filter(Boolean).join('   ')}</Text>
            </View>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={s.h1}>{TITLES[inv.kind]}</Text>
            <Text style={[s.bold, { fontSize: 10, marginTop: 3 }]}>{inv.number ?? 'DRAFT'}</Text>
            <Text style={s.small}>Date: {date(inv.docDate)}</Text>
            {inv.dueDate && inv.kind !== 'credit_note' && inv.kind !== 'debit_note' && (
              <Text style={s.small}>
                {inv.kind === 'quotation' ? 'Valid until' : 'Due'}: {date(inv.dueDate)}
              </Text>
            )}
            {inv.originalNumber && (
              <Text style={s.small}>Against invoice: {inv.originalNumber}</Text>
            )}
            {inv.supplierReference && (
              <Text style={s.small}>Supplier ref: {inv.supplierReference}</Text>
            )}
          </View>
        </View>

        {/* parties */}
        <View style={[s.row, { gap: 10, marginBottom: 12 }]}>
          <View style={[s.box, { flex: 1 }]}>
            <Text style={s.label}>{isSaleSide ? 'Bill to (buyer)' : 'Supplier'}</Text>
            <Text style={s.bold}>{d.party.name}</Text>
            {d.party.address && <Text>{d.party.address}</Text>}
            <Text style={s.small}>
              {[
                d.party.ntn && `NTN ${d.party.ntn}`,
                d.party.strn && `STRN ${d.party.strn}`,
                !d.party.ntn && d.party.cnic && `CNIC ${d.party.cnic}`,
                d.party.registered ? 'Registered' : 'Unregistered',
              ]
                .filter(Boolean)
                .join('   ')}
            </Text>
            {d.party.phone && <Text style={s.small}>{d.party.phone}</Text>}
          </View>
          <View style={[s.box, { width: 170 }]}>
            <Text style={s.label}>Summary</Text>
            <View style={s.between}>
              <Text>Value excl. tax</Text>
              <Text>{amt(inv.valueTotal)}</Text>
            </View>
            <View style={s.between}>
              <Text>Taxes</Text>
              <Text>{amt(inv.taxTotal)}</Text>
            </View>
            <View style={[s.between, { marginTop: 3 }]}>
              <Text style={s.bold}>Total ({d.org.currency})</Text>
              <Text style={s.bold}>{amt(inv.grandTotal)}</Text>
            </View>
            {(inv.kind === 'sale' || inv.kind === 'purchase') &&
              inv.status !== 'draft' &&
              inv.amountPaid + inv.credited > 0 && (
                <View style={s.between}>
                  <Text>Balance due</Text>
                  <Text>{amt(inv.balance)}</Text>
                </View>
              )}
          </View>
        </View>

        {/* lines */}
        <View style={[s.tr, { backgroundColor: '#f3f4f6' }]} fixed>
          {COLS.map((c) => (
            <Text key={c.k} style={[s.th, { width: c.w }, 'r' in c ? s.right : {}]}>
              {c.t}
            </Text>
          ))}
        </View>
        {d.lines.map((l) => (
          <View key={l.no} style={s.tr} wrap={false}>
            <Text style={[s.td, { width: '4%' }]}>{l.no}</Text>
            <View style={[s.td, { width: '29%' }]}>
              <Text>{l.name}</Text>
              <Text style={s.small}>{[l.sku, l.description].filter(Boolean).join(' - ')}</Text>
            </View>
            <Text style={[s.td, { width: '9%' }]}>{l.hsCode ?? '-'}</Text>
            <Text style={[s.td, s.right, { width: '9%' }]}>
              {qf.format(l.qty)} {l.unit}
            </Text>
            <Text style={[s.td, s.right, { width: '10%' }]}>
              {amt(l.rate)}
              {l.discount > 0 ? `\n-${amt(l.discount)}` : ''}
            </Text>
            <Text style={[s.td, s.right, { width: '11%' }]}>{amt(l.value)}</Text>
            <View style={[s.td, { width: '15%' }]}>
              <Text style={s.right}>{amt(l.taxTotal)}</Text>
              {l.taxLabel && <Text style={[s.small, s.right]}>{l.taxLabel}</Text>}
            </View>
            <Text style={[s.td, s.right, s.bold, { width: '13%' }]}>{amt(l.total)}</Text>
          </View>
        ))}

        {/* totals + words */}
        <View style={[s.between, { marginTop: 10, gap: 14 }]} wrap={false}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Amount in words</Text>
            <Text style={s.bold}>{inv.amountInWords}</Text>
            {inv.priceIncludesTax && (
              <Text style={[s.small, { marginTop: 4 }]}>Prices are inclusive of tax.</Text>
            )}
            {inv.notes && (
              <View style={{ marginTop: 8 }}>
                <Text style={s.label}>Notes</Text>
                <Text>{inv.notes}</Text>
              </View>
            )}
            {inv.terms && (
              <View style={{ marginTop: 8 }}>
                <Text style={s.label}>Terms & conditions</Text>
                <Text>{inv.terms}</Text>
              </View>
            )}
            {d.org.bankDetails && isSaleSide && inv.kind !== 'credit_note' && (
              <View style={{ marginTop: 8 }}>
                <Text style={s.label}>Bank details</Text>
                <Text>{d.org.bankDetails}</Text>
              </View>
            )}
          </View>
          <View style={{ width: 200 }}>
            <View style={s.between}>
              <Text>Value excl. tax</Text>
              <Text>{amt(inv.valueTotal)}</Text>
            </View>
            {d.taxes
              .filter((t) => !t.withheld)
              .map((t) => (
                <View key={`${t.name}${t.rate}`} style={s.between}>
                  <Text>
                    {t.name} @ {t.rate}
                  </Text>
                  <Text>{amt(t.amount)}</Text>
                </View>
              ))}
            <View
              style={[
                s.between,
                { borderTopWidth: 1, borderTopColor: ink, marginTop: 4, paddingTop: 4 },
              ]}
            >
              <Text style={[s.bold, { fontSize: 10 }]}>Total {d.org.currency}</Text>
              <Text style={[s.bold, { fontSize: 10 }]}>{amt(inv.grandTotal)}</Text>
            </View>
            {d.taxes
              .filter((t) => t.withheld)
              .map((t) => (
                <View key={`${t.name}${t.rate}`} style={s.between}>
                  <Text style={s.small}>
                    {t.name} withheld @ {t.rate}
                  </Text>
                  <Text style={s.small}>{amt(t.amount)}</Text>
                </View>
              ))}
          </View>
        </View>

        {/* FBR / verification */}
        <View style={[s.row, { marginTop: 16, gap: 10, alignItems: 'center' }]} wrap={false}>
          <Image src={qr} style={{ width: 72, height: 72 }} />
          {inv.fbrNumber && fbrLogo && (
            <Image src={fbrLogo} style={{ width: 72, height: 72, objectFit: 'contain' }} />
          )}
          <View>
            {inv.fbrNumber ? (
              <>
                <Text style={s.label}>FBR Digital Invoicing</Text>
                <Text style={s.bold}>FBR Invoice No. {inv.fbrNumber}</Text>
                {inv.fbrEnvironment === 'sandbox' && (
                  <Text style={s.small}>Sandbox - not a valid tax invoice</Text>
                )}
              </>
            ) : (
              <>
                <Text style={s.label}>Verification</Text>
                <Text style={s.small}>
                  Scan for the document number, date, seller NTN and total.
                </Text>
              </>
            )}
          </View>
        </View>

        <Text
          style={[
            s.small,
            { position: 'absolute', bottom: 18, left: 32, right: 32, textAlign: 'center' },
          ]}
          render={({ pageNumber, totalPages }) =>
            `${d.org.footer ? `${d.org.footer.replace(/\s*\n\s*/g, ' · ')}   ` : ''}This is a computer-generated document.   Page ${String(pageNumber)} of ${String(totalPages)}`
          }
          fixed
        />
      </Page>
    </Document>
  );
}
