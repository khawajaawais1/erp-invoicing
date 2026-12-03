import { NextResponse, type NextRequest } from 'next/server';
import { logger } from '@/lib/logger';
import { clientIp } from '@/lib/client-ip';
import { rateLimit } from '@/lib/rate-limit';

/** Content-Security-Policy violation reports (report-uri). Logged without query strings. */
export async function POST(request: NextRequest) {
  if (!rateLimit(`csp:${await clientIp()}`, 30, 60_000).ok)
    return new NextResponse(null, { status: 429 });
  const text = await request.text();
  if (text.length > 8000) return new NextResponse(null, { status: 413 });
  try {
    const body = JSON.parse(text) as { 'csp-report'?: Record<string, unknown> };
    const r = body['csp-report'] ?? {};
    const strip = (v: unknown) =>
      typeof v === 'string' ? v.split('?')[0]?.slice(0, 300) : undefined;
    logger.warn('csp.violation', {
      directive:
        typeof r['effective-directive'] === 'string'
          ? r['effective-directive']
          : r['violated-directive'],
      blocked: strip(r['blocked-uri']),
      page: strip(r['document-uri']),
      source: strip(r['source-file']),
      line: r['line-number'],
    });
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  return new NextResponse(null, { status: 204 });
}
