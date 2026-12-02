import 'server-only';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';
import type { Database } from '@/types/database';

/**
 * Service-role client — BYPASSES RLS. Server-only (guarded by `server-only` and an
 * ESLint rule). Use solely for Auth admin APIs (e.g. invitation emails), never for
 * tenant data reads/writes. Returns null when the key is not configured.
 */
export function createAdminClient() {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return createSupabaseClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    },
  );
}
