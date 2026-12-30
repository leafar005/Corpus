import { createClient } from 'npm:@supabase/supabase-js@2.112.4';
import { corsHeadersForRequest, handleCorsPreflight } from '../_shared/cors.ts';
import { canonicalGames, validId } from '../_shared/catalog.ts';
import { unavailable } from '../_shared/provider.ts';

Deno.serve(async req => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  const headers = corsHeadersForRequest(req);
  if (req.method !== 'POST') return new Response(null, { status: 405, headers });
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    if (!token) return new Response(null, { status: 401, headers });
    const { data: { user }, error } = await db.auth.getUser(token);
    if (error || !user) return new Response(null, { status: 401, headers });
    const { ids } = await req.json();
    if (!Array.isArray(ids) || !ids.length || ids.length > 25 || !ids.every(validId)) {
      return new Response(null, { status: 400, headers });
    }
    const { data } = await db.from('games').select('igdb_id').in('igdb_id', ids).throwOnError();
    const missing = [...new Set<number>(ids)].filter(id => !data.some(g => g.igdb_id === id));
    if (missing.length) {
      const rows = await canonicalGames(db, user.id, missing);
      await db.from('games').upsert(rows, { onConflict: 'igdb_id', ignoreDuplicates: true }).throwOnError();
    }
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    return unavailable(error, headers);
  }
});
