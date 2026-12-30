import { createClient } from 'npm:@supabase/supabase-js@2.112.4';
import { corsHeadersForRequest, handleCorsPreflight } from '../_shared/cors.ts';
import { quota, unavailable } from '../_shared/provider.ts';

Deno.serve(async req => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  const headers = corsHeadersForRequest(req);
  const invalid = () => Response.json({ error: 'INVALID_STEAM_PROFILE' }, { headers, status: 400 });
  if (req.method !== 'POST') return new Response(null, { status: 405, headers });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return new Response(null, { status: 401, headers });
    const { data: { user }, error } = await db.auth.getUser(token);
    if (error || !user) return new Response(null, { status: 401, headers });
    const { owner, urlOrId, unlink } = await req.json();
    if (owner !== user.id) return new Response(null, { status: 403, headers });
    if (unlink === true && urlOrId === undefined) {
      // reset_steam_link clears presence, snapshots and pending jobs atomically.
      await db.from('users').update({ steam_id: null, steam_name: null })
        .eq('id', user.id).select('id').single().throwOnError();
      return Response.json({ success: true }, { headers });
    }

    const input = typeof urlOrId === 'string' ? urlOrId.trim() : '';
    const path = input.match(/^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(?:profiles|id)\/([\w-]{2,64})\/?(?:[?#].*)?$/i);
    const key = Deno.env.get('STEAM_WEB_API_KEY');
    if (!key || !/^[\w-]{2,64}$/.test(path?.[1] ?? input)) return invalid();
    const reserve = quota(db, user.id, 'steam-link');
    const steam = async (endpoint: string, params: Record<string, string>) => {
      await reserve();
      const url = new URL('https://api.steampowered.com/ISteamUser/' + endpoint);
      url.search = new URLSearchParams({ key: key!, ...params }).toString();
      const response = await fetch(url, { signal: AbortSignal.timeout(6000), redirect: 'error' });
      await reserve(response);
      if (!response.ok) throw new Error('Steam unavailable');
      return (await response.json()).response;
    }

    const { data: before } = await db.from('users').select('steam_id').eq('id', user.id).single().throwOnError();
    let steamId = path?.[1] ?? input;
    if (!/^7656119\d{10}$/.test(steamId)) {
      const match = await steam('ResolveVanityURL/v1/', { vanityurl: steamId });
      if (match?.success !== 1 || !/^7656119\d{10}$/.test(match.steamid)) return invalid();
      steamId = match.steamid;
    }
    const result = await steam('GetPlayerSummaries/v0002/', { steamids: steamId });
    const player = result?.players?.[0];
    if (player?.steamid !== steamId) return invalid();

    const app = Number(player.gameid);
    const playing = Number.isSafeInteger(app) && app > 0 && app <= 2147483647;
    const steamName = player.personaname || steamId;
    const now = new Date().toISOString();
    const change = db.from('users').update({
      steam_id: steamId, steam_name: steamName, steam_presence_updated_at: now,
      currently_playing_appid: playing ? app : null,
      currently_playing_name: playing ? player.gameextrainfo ?? null : null,
      currently_playing_since: playing ? now : null,
    }).eq('id', user.id);
    // Discard a slow lookup if the owner changed their link in another tab.
    await (before.steam_id == null ? change.is('steam_id', null) : change.eq('steam_id', before.steam_id))
      .select('id').single().throwOnError();
    return Response.json({ success: true, steamId, steamName }, { headers });
  } catch (error) {
    return unavailable(error, headers);
  }
});
