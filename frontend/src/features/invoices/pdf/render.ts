import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { renderToBuffer } from '@react-pdf/renderer';
import QRCode from 'qrcode';
import type { PrintFormat } from '@erp/shared';
import { InvoicePdf } from './document';
import { ReceiptPdf } from './receipt';
import { StickersPdf } from './stickers';
import type { InvoicePrintData } from './data';

let fbrLogoCache: string | null | undefined;
/** Optional official FBR DI logo: put the image from FBR's technical document at public/fbr-di-logo.png. */
async function fbrLogo(): Promise<string | null> {
  if (fbrLogoCache !== undefined) return fbrLogoCache;
  try {
    const buf = await readFile(path.join(process.cwd(), 'public', 'fbr-di-logo.png'));
    fbrLogoCache = `data:image/png;base64,${buf.toString('base64')}`;
  } catch {
    fbrLogoCache = null;
  }
  return fbrLogoCache;
}

export async function renderInvoicePdf(
  d: InvoicePrintData,
  format: PrintFormat = 'a4',
  opts: { perUnit?: boolean } = {},
): Promise<Buffer> {
  if (format === 'stickers')
    return renderToBuffer(StickersPdf({ d, perUnit: opts.perUnit ?? false }));
  // FBR: QR version 2 (25×25) carrying the FBR invoice number, printed at 1 inch.
  const qrText = d.invoice.fbrNumber
    ? d.invoice.fbrNumber
    : [
        d.invoice.number ?? 'DRAFT',
        d.invoice.docDate,
        d.org.ntn ?? '',
        `${d.org.currency} ${d.invoice.grandTotal.toFixed(2)}`,
      ].join('|');
  const qr = await QRCode.toDataURL(qrText, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 300,
    ...(d.invoice.fbrNumber && qrText.length <= 26 ? { version: 2 } : {}),
  });
  const logo = await fbrLogo();
  return renderToBuffer(
    format === 'receipt'
      ? ReceiptPdf({ d, qr, fbrLogo: logo })
      : InvoicePdf({ d, qr, fbrLogo: logo }),
  );
}

export function pdfFileName(d: InvoicePrintData, format: PrintFormat = 'a4') {
  const base = (d.invoice.number ?? `draft-${d.invoice.id.slice(0, 8)}`).replace(
    /[^A-Za-z0-9-]/g,
    '_',
  );
  return `${base}${format === 'a4' ? '' : `-${format}`}.pdf`;
}
