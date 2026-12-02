import { NextResponse, type NextRequest } from 'next/server';
import { safeNextPath } from '@/lib/routes';
import { createClient } from '@/lib/supabase/server';

/** PKCE code exchange (used if the project keeps Supabase's default email templates or adds OAuth). */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const next = safeNextPath(searchParams.get('next'));
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }
  return NextResponse.redirect(new URL('/verify?error=expired', origin));
}
