import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';

/** Full organization row (RLS: members only). */
export const getOrganization = cache(async (organizationId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('organizations')
    .select('*')
    .eq('id', organizationId)
    .single();
  if (error) throw new Error(error.message);
  return data;
});

/** Short-lived signed URL for a private Storage object (null when absent). */
export const getSignedAssetUrl = cache(async (path: string | null | undefined) => {
  if (!path) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from('org-assets').createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
});
