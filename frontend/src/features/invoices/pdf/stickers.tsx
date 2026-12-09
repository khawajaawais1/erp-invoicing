import 'server-only';
import { Document, Page, Text } from '@react-pdf/renderer';
import { LABEL_SIZES, PT_PER_MM, stickersFor } from '@erp/shared';
import type { InvoicePrintData } from './data';

/**
 * Price stickers: one label per page (what label printers expect), sized from the org's
 * sticker setting. Each shows the item, its price per unit (taxes included) and the SKU.
 */
export function StickersPdf({ d, perUnit }: { d: InvoicePrintData; perUnit: boolean }) {
  const size = LABEL_SIZES[d.org.labelSize];
  const w = size.w * PT_PER_MM;
  const h = size.h * PT_PER_MM;
  const big = size.h >= 40;
  const nf = new Intl.NumberFormat(d.org.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const stickers = stickersFor(
    d.lines.map((l) => ({
      name: l.name,
      sku: l.sku,
      unit: l.unit,
      qty: String(l.qty),
      total: String(l.total),
    })),
    perUnit,
  );
  return (
    <Document title={`Stickers ${d.invoice.number ?? 'DRAFT'}`} author={d.org.name}>
      {stickers.length === 0 ? (
        <Page size={[w, h]} style={{ padding: 4, fontSize: 7, fontFamily: 'Helvetica' }}>
          <Text>No items</Text>
        </Page>
      ) : (
        stickers.map((st, i) => (
          <Page
            key={i}
            size={[w, h]}
            style={{
              padding: big ? 6 : 3,
              fontFamily: 'Helvetica',
              color: '#000',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ fontSize: big ? 6.5 : 5 }}>{d.org.name}</Text>
            <Text style={{ fontSize: big ? 10 : 7, fontFamily: 'Helvetica-Bold', maxLines: 2 }}>
              {st.name}
            </Text>
            <Text style={{ fontSize: big ? 16 : 11, fontFamily: 'Helvetica-Bold' }}>
              {d.org.currency} {nf.format(Number(st.price))}
              <Text style={{ fontSize: big ? 7 : 5.5, fontFamily: 'Helvetica' }}> / {st.unit}</Text>
            </Text>
            <Text style={{ fontSize: big ? 6 : 4.5 }}>{st.sku}</Text>
          </Page>
        ))
      )}
    </Document>
  );
}
