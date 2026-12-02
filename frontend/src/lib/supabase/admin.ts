import 'server-only';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';
import type { Database } from '@/types/database';

/**
 * Service-role client — BYPASSES RLS. Server-only (guarded by `server-only` and an
 * ESLint rule). Allowed uses only: Auth admin APIs (invitation emails), reading the
 * FBR token and recording FBR results (lib/einvoice). Never for general tenant
 * reads/writes. Returns null when the key is not configured.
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

/** True when the service-role key is configured (for readiness checks in pages). */
export const hasServiceRole = () => !!env.SUPABASE_SERVICE_ROLE_KEY;
