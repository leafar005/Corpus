import type { SupabaseClient } from "npm:@supabase/supabase-js@2.112.4";

type Provider = 'metacritic' | 'duracionde' | 'steam-link' | 'igdb' | 'stash';
export function retrySeconds(header: string | null) {
  const value = Number(header);
  const seconds = Number.isFinite(value) ? value : (Date.parse(header ?? '') - Date.now()) / 1000;
  return Number.isFinite(seconds) ? Math.min(86400, Math.max(60, Math.ceil(seconds))) : 60;
}

export class ProviderBusy extends Error {
  constructor(readonly retryAfter = 60) { super('Proveedor no disponible temporalmente'); }
}

export function quota(db: SupabaseClient, owner: string | null, provider: Provider) {
  return async (response?: Response) => {
    if (response && response.status !== 429) return;
    const pause = response ? retrySeconds(response.headers.get('Retry-After')) : null;
    const { data, error } = await db.rpc('reserve_provider', {
      p_provider: provider, p_owner: owner, p_pause: pause,
    }).abortSignal(AbortSignal.timeout(3000));
    if (error || pause || data !== true) throw new ProviderBusy(pause ?? 60);
  };
}

export function unavailable(error: unknown, headers: Record<string, string>, fallback?: unknown) {
  if (fallback) return Response.json(fallback, { headers });
  const busy = error instanceof ProviderBusy;
  return Response.json({ error: busy ? 'RATE_LIMITED' : 'PROVIDER_UNAVAILABLE' }, {
    status: busy ? 429 : 503,
    headers: busy ? { ...headers, 'Retry-After': String(error.retryAfter) } : headers,
  });
}
