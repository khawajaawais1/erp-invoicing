import 'server-only';
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { PT_PER_MM, type InvoiceKind } from '@erp/shared';
import type { InvoicePrintData } from './data';

/* eslint-disable jsx-a11y/alt-text -- react-pdf <Image> renders into a PDF and has no alt prop */

const TITLES: Record<InvoiceKind, string> = {
  sale: 'SALES TAX INVOICE',
  purchase: 'PURCHASE INVOICE',
  quotation: 'QUOTATION',
  credit_note: 'CREDIT NOTE',
  debit_note: 'DEBIT NOTE',
};

const s = StyleSheet.create({
  center: { textAlign: 'center' },
  bold: { fontFamily: 'Helvetica-Bold' },
  rule: {
    borderBottomWidth: 0.75,
    borderBottomColor: '#000',
    borderStyle: 'dashed',
    marginVertical: 4,
  },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
});

/** Page height for a thermal roll: long enough for everything on one page. */
function receiptHeight(d: InvoicePrintData, narrow: boolean) {
  const chars = narrow ? 26 : 40;
  const wrap = (t: string | null | undefined) => (t ? Math.ceil(t.length / chars) : 0);
  let pt = 165; // header, totals, footer
  pt += d.lines.reduce((h, l) => h + 13 + wrap(l.name) * 10, 0);
  pt += d.taxes.length * 11;
  pt += (wrap(d.org.address) + wrap(d.org.footer) + wrap(d.invoice.notes)) * 10;
  pt += wrap(d.org.legalName || d.org.name) * 8;
  if (d.invoice.fbrNumber) pt += 95;
  if (d.org.logo) pt += 40;
  return Math.max(pt, 180);
}

/**
 * Small-paper (58/80 mm) receipt for thermal POS printers: org, number/date, items as
 * "qty × rate = total", tax lines, total, paid/balance, FBR number + QR when submitted.
 */
export function ReceiptPdf({
  d,
  qr,
  fbrLogo,
}: {
  d: InvoicePrintData;
  qr: string;
  fbrLogo: string | null;
}) {
  const narrow = d.org.receiptWidth === '58';
  const width = Number(d.org.receiptWidth) * PT_PER_MM;
  const fs = narrow ? 6.5 : 7.5;
  const nf = new Intl.NumberFormat(d.org.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const qf = new Intl.NumberFormat(d.org.locale, { maximumFractionDigits: 3 });
  const df = new Intl.DateTimeFormat(d.org.locale, {
    dateStyle: 'medium',
    timeZone: d.org.timezone,
  });
  const amt = (v: number | string) => nf.format(Number(v));
  const inv = d.invoice;
  const walkIn = /walk[- ]?in|cash/i.test(d.party.name);

  return (
    <Document title={`${TITLES[inv.kind]} ${inv.number ?? 'DRAFT'}`} author={d.org.name}>
      <Page
        size={[width, receiptHeight(d, narrow)]}
        style={{ padding: narrow ? 6 : 10, fontSize: fs, fontFamily: 'Helvetica', color: '#000' }}
      >
        {d.org.logo && (
          <Image
            src={d.org.logo}
            style={{
              width: 36,
              height: 36,
              objectFit: 'contain',
              alignSelf: 'center',
              marginBottom: 2,
            }}
          />
        )}
        <Text style={[s.center, s.bold, { fontSize: fs + 3 }]}>
          {d.org.legalName || d.org.name}
        </Text>
        {d.org.address && <Text style={s.center}>{d.org.address}</Text>}
        {d.org.phone && <Text style={s.center}>{d.org.phone}</Text>}
        {(d.org.ntn ?? d.org.strn) && (
          <Text style={s.center}>
            {[d.org.ntn && `NTN ${d.org.ntn}`, d.org.strn && `STRN ${d.org.strn}`]
              .filter(Boolean)
              .join('  ')}
          </Text>
        )}
        <View style={s.rule} />
        <Text style={[s.center, s.bold]}>
          {inv.status === 'draft' ? 'DRAFT — ' : inv.status === 'cancelled' ? 'CANCELLED — ' : ''}
          {TITLES[inv.kind]}
        </Text>
        <View style={s.between}>
          <Text>{inv.number ?? 'DRAFT'}</Text>
          <Text>{df.format(new Date(`${inv.docDate}T12:00:00Z`))}</Text>
        </View>
        {!walkIn && (
          <Text>
            {d.party.name}
            {d.party.ntn ? `  NTN ${d.party.ntn}` : ''}
          </Text>
        )}
        <View style={s.rule} />

        {d.lines.map((l) => (
          <View key={l.no} style={{ marginBottom: 3 }} wrap={false}>
            <Text style={s.bold}>{l.name}</Text>
            <View style={s.between}>
              <Text>
                {qf.format(l.qty)} {l.unit} × {amt(l.rate)}
                {l.discount ? `  (−${amt(l.discount)})` : ''}
              </Text>
              <Text>{amt(l.total)}</Text>
            </View>
          </View>
        ))}
        <View style={s.rule} />

        <View style={s.between}>
          <Text>Value excl. tax</Text>
          <Text>{amt(inv.valueTotal)}</Text>
        </View>
        {d.taxes.map((t) => (
          <View key={`${t.name}${t.rate}`} style={s.between}>
            <Text>
              {t.name} {t.rate}
              {t.withheld ? ' (withheld)' : ''}
            </Text>
            <Text>{amt(t.amount)}</Text>
          </View>
        ))}
        <View style={[s.between, { marginTop: 3 }]}>
          <Text style={[s.bold, { fontSize: fs + 3 }]}>TOTAL</Text>
          <Text style={[s.bold, { fontSize: fs + 3 }]}>
            {d.org.currency} {amt(inv.grandTotal)}
          </Text>
        </View>
        {inv.amountPaid > 0 && (
          <>
            <View style={s.between}>
              <Text>Paid</Text>
              <Text>{amt(inv.amountPaid)}</Text>
            </View>
            <View style={s.between}>
              <Text>Balance</Text>
              <Text>{amt(inv.balance)}</Text>
            </View>
          </>
        )}
        {inv.notes && <Text style={{ marginTop: 4 }}>{inv.notes}</Text>}

        {inv.fbrNumber && (
          <View style={{ alignItems: 'center', marginTop: 6 }}>
            <View style={s.rule} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {fbrLogo && <Image src={fbrLogo} style={{ width: 40, height: 40 }} />}
              <Image src={qr} style={{ width: 72, height: 72 }} />
            </View>
            <Text style={s.bold}>FBR Invoice No.</Text>
            <Text>{inv.fbrNumber}</Text>
          </View>
        )}
        <View style={s.rule} />
        <Text style={s.center}>{d.org.footer ?? 'Thank you!'}</Text>
      </Page>
    </Document>
  );
}
