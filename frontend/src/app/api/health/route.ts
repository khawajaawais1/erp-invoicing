import { NextResponse } from 'next/server';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';

/**
 * Uptime check for a free monitor (e.g. UptimeRobot): 200 when the app and Supabase
 * Auth/DB gateway answer, 503 otherwise. Reveals nothing beyond up/down.
 */
export async function GET() {
  const started = Date.now();
  let supabase: 'ok' | 'down' = 'down';
  try {
    const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    });
    supabase = res.ok ? 'ok' : 'down';
  } catch {
    supabase = 'down';
  }
  const ok = supabase === 'ok';
  return NextResponse.json(
    { status: ok ? 'ok' : 'degraded', supabase, ms: Date.now() - started },
    { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } },
  );
}
