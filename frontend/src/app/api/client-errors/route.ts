import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import { clientIp } from '@/lib/client-ip';
import { rateLimit } from '@/lib/rate-limit';

const schema = z.object({
  message: z.string().max(500),
  stack: z.string().max(4000).optional(),
  digest: z.string().max(100).optional(),
  source: z.string().max(40),
  path: z
    .string()
    .max(300)
    .regex(/^\/[^?#]*$/, 'path only'),
});

/** Browser error reports → structured server log (Vercel logs). Anonymous, size- and rate-limited. */
export async function POST(request: NextRequest) {
  if (!rateLimit(`client-errors:${await clientIp()}`, 30, 60_000).ok)
    return new NextResponse(null, { status: 429 });
  const text = await request.text();
  if (text.length > 6000) return new NextResponse(null, { status: 413 });
  let parsed: z.infer<typeof schema>;
  try {
    parsed = schema.parse(JSON.parse(text));
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  logger.error('client.error', {
    ...parsed,
    userAgent: request.headers.get('user-agent')?.slice(0, 200),
  });
  return new NextResponse(null, { status: 204 });
}
