import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { safeRedirectFromUrl } from '@/lib/routes';
import { createClient } from '@/lib/supabase/server';

const TYPES: EmailOtpType[] = [
  'signup',
  'email',
  'magiclink',
  'recovery',
  'invite',
  'email_change',
];

/**
 * Target of every auth email (token-hash flow). Verifies the OTP server-side, sets the
 * session cookie, then redirects to a same-origin `next`. Invited users choose a password
 * first; recovery goes straight to the password form.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get('token_hash');
  const typeParam = searchParams.get('type');
  const type = TYPES.find((t) => t === typeParam);
  const next = safeRedirectFromUrl(searchParams.get('next'), origin, '/');

  if (!tokenHash || !type) {
    return NextResponse.redirect(new URL('/verify?error=invalid', origin));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) {
    return NextResponse.redirect(new URL('/verify?error=expired', origin));
  }

  if (type === 'invite') {
    return NextResponse.redirect(
      new URL(`/reset-password/update?next=${encodeURIComponent(next)}`, origin),
    );
  }
  if (type === 'recovery') {
    return NextResponse.redirect(new URL('/reset-password/update', origin));
  }
  return NextResponse.redirect(new URL(next, origin));
}
