import 'server-only';
import { fetch as undiciFetch, ProxyAgent } from 'undici';
import { env } from '@/lib/env';

/**
 * FBR (PRAL) only accepts calls from whitelisted IPs. Vercel's IPs change, so when
 * FIXIE_URL (set by the Fixie Vercel integration) is present, FBR calls go through
 * Fixie's static IPs. HTTPS is tunnelled end to end; Fixie can't read the token.
 */
let agent: ProxyAgent | null = null;
function proxy(): ProxyAgent | null {
  if (!env.FIXIE_URL) return null;
  agent ??= new ProxyAgent(env.FIXIE_URL);
  return agent;
}

export function viaStaticIp(): boolean {
  return Boolean(env.FIXIE_URL);
}

/** fetch() for FBR: through the static-IP proxy when configured. */
export async function fbrFetch(
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal },
): Promise<{ status: number; ok: boolean; text: () => Promise<string> }> {
  const dispatcher = proxy();
  if (!dispatcher) return fetch(url, init);
  return undiciFetch(url, { ...init, dispatcher });
}

/** The public IP FBR sees for our calls (for checking the PRAL whitelist). */
export async function outgoingIp(): Promise<string> {
  const res = await fbrFetch('https://api.ipify.org?format=json', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`IP check failed (HTTP ${String(res.status)})`);
  const body = JSON.parse(await res.text()) as { ip?: string };
  if (!body.ip) throw new Error('IP check returned no address');
  return body.ip;
}
