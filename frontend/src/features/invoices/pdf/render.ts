import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { renderToBuffer } from '@react-pdf/renderer';
import QRCode from 'qrcode';
import { InvoicePdf } from './document';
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

export async function renderInvoicePdf(d: InvoicePrintData): Promise<Buffer> {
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
  return renderToBuffer(InvoicePdf({ d, qr, fbrLogo: await fbrLogo() }));
}

export function pdfFileName(d: InvoicePrintData) {
  return `${(d.invoice.number ?? `draft-${d.invoice.id.slice(0, 8)}`).replace(/[^A-Za-z0-9-]/g, '_')}.pdf`;
}
