import type { NextRequest } from 'next/server';
import { logger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { loadInvoicePrintData } from '@/features/invoices/pdf/data';
import { pdfFileName, renderInvoicePdf } from '@/features/invoices/pdf/render';

export const runtime = 'nodejs';

/**
 * GET /api/invoices/:id/pdf?org=<uuid>[&format=a4|receipt|stickers][&per=unit][&download=1]
 * Rendered as the signed-in user (RLS).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const org = request.nextUrl.searchParams.get('org') ?? '';
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(id) || !uuid.test(org)) return new Response('Not found', { status: 404 });

  const supabase = await createClient();
  const { data: role } = await supabase.rpc('current_org_role', { p_org_id: org });
  if (!role) return new Response('Not found', { status: 404 });

  try {
    const d = await loadInvoicePrintData(org, id);
    if (!d) return new Response('Not found', { status: 404 });
    const f = request.nextUrl.searchParams.get('format');
    const format = f === 'receipt' || f === 'stickers' ? f : 'a4';
    const pdf = await renderInvoicePdf(d, format, {
      perUnit: request.nextUrl.searchParams.get('per') === 'unit',
    });
    const disposition = request.nextUrl.searchParams.get('download') ? 'attachment' : 'inline';
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${disposition}; filename="${pdfFileName(d, format)}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (e) {
    logger.error('invoice.pdf.failed', { id, error: e instanceof Error ? e.message : String(e) });
    return new Response('Could not create the PDF', { status: 500 });
  }
}
