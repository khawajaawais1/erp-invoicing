import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isAuthOnlyPath, isPublicPath } from '@/lib/routes';
import type { Database } from '@/types/database';

/**
 * Refreshes the Supabase session cookie on every request and gates routes:
 *  - unauthenticated → /login?next=<path> (except public paths)
 *  - authenticated on /login etc. → /
 * Server Actions still re-validate the user (middleware is not a security boundary).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;

  // Supabase's DEFAULT email templates (PKCE) redirect to `<redirect_to>?code=…`.
  // Forward any such code to the exchange route so those links sign the user in.
  const code = request.nextUrl.searchParams.get('code');
  if (code && !request.nextUrl.pathname.startsWith('/auth/')) {
    const callback = new URL('/auth/callback', request.url);
    callback.searchParams.set('code', code);
    callback.searchParams.set('next', request.nextUrl.pathname);
    return NextResponse.redirect(callback);
  }

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });

  // IMPORTANT: getUser() revalidates the JWT with Supabase Auth; don't use getSession() here.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;

  if (!user && !isPublicPath(pathname)) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', pathname + search);
    return redirectWithCookies(login, response);
  }

  if (user && isAuthOnlyPath(pathname)) {
    return redirectWithCookies(new URL('/', request.url), response);
  }

  return response;
}

function redirectWithCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url);
  for (const c of from.cookies.getAll()) redirect.cookies.set(c);
  return redirect;
}
