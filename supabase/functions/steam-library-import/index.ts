import { createClient } from "npm:@supabase/supabase-js@2.112.4";
import { igdbGamesRequest, IGDB_FIELDS, getIgdbAccessToken } from '../_shared/igdb-client.ts';
import { corsHeadersForRequest, handleCorsPreflight } from '../_shared/cors.ts';

const IGDB_CLIENT_ID = Deno.env.get('IGDB_CLIENT_ID') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const STEAM_WEB_API_KEY = Deno.env.get('STEAM_WEB_API_KEY') ?? '';

// Blacklist similar to sync-bundles
const STEAM_LIBRARY_BLACKLIST = [
  'soundtrack', 'ost', 'artbook', 'dedicated server', 'sdk',
  'demo', 'beta', 'test server', 'benchmark', 'tool'
];

function isBlacklisted(title: string): boolean {
  const lower = title.toLowerCase().trim();
  if (!lower) return true;
  for (const word of STEAM_LIBRARY_BLACKLIST) {
    if (lower.includes(word)) return true;
  }
  return false;
}


Deno.serve(async (req) => {
  const FUNCTION_START = Date.now();
  const TIME_BUDGET_MS = 120_000;

  function timeLeft(): number {
    return TIME_BUDGET_MS - (Date.now() - FUNCTION_START);
  }

  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  const corsHeaders = corsHeadersForRequest(req);

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('No authorization header provided');
    }

    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const supabaseUser = createClient(SUPABASE_URL, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } }
    });

    const { data: { user }, error: authError } = await supabaseUser.auth.getUser();
    if (authError || !user) {
      throw new Error('Unauthorized');
    }

    const body = await req.json().catch(() => ({}));
    if (body && body.jobId == null && body.cursor == null) {
      return Response.json({
        error: 'UPDATE_REQUIRED',
        message: 'Actualiza Corpus para importar Steam. El cliente anterior no permite reanudar la descarga.',
      }, { status: 426, headers: corsHeaders });
    }
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('steam_id')
      .eq('id', user.id)
      .single();

    if (userError || !userData?.steam_id) {
      throw new Error('STEAM_NOT_LINKED');
    }

    const steamId = userData.steam_id;
    const { jobId, cursor, minPlaytimeMinutes } = body;
    if (typeof jobId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(jobId) ||
        !Number.isSafeInteger(cursor) || cursor < 0 ||
        !Number.isSafeInteger(minPlaytimeMinutes) || minPlaytimeMinutes < 0)
      throw new Error('INVALID_IMPORT_REQUEST');

    const response = (page: unknown) => new Response(JSON.stringify(page), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
    const readPage = async (position: number) => {
      const { data } = await supabase.from('steam_import_pages').select('payload')
        .eq('job_id', jobId).eq('start_at', position).single().throwOnError();
      return data.payload;
    };
    const { data: job } = await supabase.from('steam_import_jobs')
      .select('id,user_id,status,steam_id,min_playtime_minutes,resume_cursor,matched_games,unmatched_games')
      .eq('user_id', user.id).eq('id', jobId).maybeSingle().throwOnError();

    let gamesToProcess: any[];
    if (job) {
      if (job.steam_id !== steamId || job.min_playtime_minutes !== minPlaytimeMinutes ||
          !['running','completed'].includes(job.status) || cursor > job.resume_cursor)
        throw new Error('STEAM_JOB_CHANGED');
      if (cursor < job.resume_cursor || job.status === 'completed')
        return response(await readPage(cursor));
      gamesToProcess = await readPage(-1);
    } else {
      if (cursor !== 0) throw new Error('STEAM_JOB_CHANGED');
      const steamRes = await fetch(`https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${STEAM_WEB_API_KEY}&steamid=${steamId}&include_appinfo=1&include_played_free_games=1&format=json`, { signal: AbortSignal.timeout(10000) });
      if (!steamRes.ok) throw new Error(`STEAM_API_ERROR: ${steamRes.status}`);
      const { response: source } = await steamRes.json();
      const visible = !!source && Object.keys(source).length > 0;
      await supabase.from('users').update({ steam_profile_public: visible })
        .eq('id', user.id).eq('steam_id', steamId).select('id').single().throwOnError();
      if (!visible) throw new Error('PRIVATE_PROFILE');
      if ((source.game_count ?? 0) > (source.games?.length ?? 0)) throw new Error('INCOMPLETE_LIBRARY');
      gamesToProcess = (source.games ?? [])
        .filter((g: any) => (g.playtime_forever ?? 0) >= minPlaytimeMinutes && !isBlacklisted(g.name || ''))
        .map(({ appid, name, playtime_forever, rtime_last_played }: any) =>
          ({ appid, name, playtime_forever, rtime_last_played }))
        .sort((a: any, b: any) => a.appid - b.appid);
      await supabase.rpc('start_steam_snapshot', {
        p_owner: user.id, p_job: jobId, p_steam: steamId, p_min: minPlaytimeMinutes, p_source: gamesToProcess,
      }).throwOnError();
    }
    let resumeCursor = cursor;
    let matchedGames = job?.matched_games ?? 0;
    let unmatchedGames = job?.unmatched_games ?? 0;
    const allCatalogGames: any[] = [];
    const allUserGames: any[] = [];

    const BATCH_SIZE = 50;
    
    let steamSourceId: number | null = null;
    {
      const token = await getIgdbAccessToken();
      const res = await fetch('https://api.igdb.com/v4/external_game_sources', {
        signal: AbortSignal.timeout(8000),
        method: 'POST',
        headers: {
          'Client-ID': IGDB_CLIENT_ID,
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
        },
        body: 'fields id, name; limit 50;'
      });
      if (res.ok) {
        const sources = await res.json();
        const steamSource = sources.find((s: any) => s.name?.toLowerCase() === 'steam');
        if (steamSource) steamSourceId = steamSource.id;
      }
    }

    const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

    if (resumeCursor < gamesToProcess.length) {
      const chunk = gamesToProcess.slice(resumeCursor, resumeCursor + BATCH_SIZE);
      const appIds = chunk.map((g: any) => g.appid);
      
      const orConditions = appIds.map((id: number) => `uid = "${id}"`).join(' | ');
      const sourceFilter = steamSourceId !== null ? `external_game_source = ${steamSourceId}` : `category = 1`;
      const query = `fields uid, game; where ${sourceFilter} & (${orConditions}); limit 500;`;
      
      const token = await getIgdbAccessToken();
      const igdbExtRes = await fetch('https://api.igdb.com/v4/external_games', {
        signal: AbortSignal.timeout(8000),
        method: 'POST',
        headers: { 'Client-ID': IGDB_CLIENT_ID, 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' },
        body: query
      });

      const steamIdToIgdbId: Record<number, number> = {};
      if (!igdbExtRes.ok) throw new Error('IGDB_UNAVAILABLE');
      {
        const extGames = await igdbExtRes.json();
        for (const ext of extGames) {
          if (ext.uid && ext.game) steamIdToIgdbId[parseInt(ext.uid)] = ext.game;
        }
      }

      const igdbIdsToFetch = Array.from(new Set(Object.values(steamIdToIgdbId)));
      const igdbIdToGameMap: Record<number, any> = {};
      
      if (igdbIdsToFetch.length > 0) {
        const gameQuery = `${IGDB_FIELDS} where id = (${igdbIdsToFetch.join(',')}); limit 500;`;
        const igdbGames = await igdbGamesRequest(gameQuery);
        for (const g of igdbGames) igdbIdToGameMap[g.id] = g;
      }

      const resolvedGamesForCatalog: any[] = [];
      const userGamesUpserts: any[] = [];

      for (const steamGame of chunk) {
        const appId = steamGame.appid;
        const igdbId = steamIdToIgdbId[appId];
        let gameObj: any = null;

        if (igdbId && igdbIdToGameMap[igdbId]) {
          const raw = igdbIdToGameMap[igdbId];
          gameObj = {
            igdb_id: raw.id,
            title: raw.name,
            cover_url: raw.cover?.image_id ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${raw.cover.image_id}.jpg` : null,
            release_date: raw.first_release_date ? new Date(raw.first_release_date * 1000).toISOString().split('T')[0] : null,
            genres: raw.genres?.map((g: any) => g.name) || [],
            steam_app_id: appId,
            summary: raw.summary,
            platforms: raw.platforms?.map((p: any) => p.name) || [],
            developer: raw.involved_companies?.find((c: any) => c.developer)?.company?.name || null,
            category: raw.category,
            parent_game: raw.parent_game,
            themes: raw.themes?.map((t: any) => t.name) || [],
            game_modes: raw.game_modes?.map((m: any) => m.name) || [],
            player_perspectives: raw.player_perspectives?.map((p: any) => p.name) || [],
            collection: raw.collection?.name || raw.collections?.[0]?.name || null,
            franchises: raw.franchises?.map((f: any) => f.name) || [],
            game_engines: raw.game_engines?.map((e: any) => e.name) || [],
          };
          matchedGames++;
        }

        // Fallback únicamente si no hubo match IGDB (evita 150ms + appdetails por juego ya resuelto)
        if (!gameObj) {
          if (timeLeft() <= 5000) throw new Error('INCOMPLETE_PAGE');
          const fallbackRes = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appId}&l=spanish`, { signal: AbortSignal.timeout(10000) });
          if (!fallbackRes.ok) throw new Error('STEAM_STORE_UNAVAILABLE');
          const fallbackJson = await fallbackRes.json();
          const appData = fallbackJson[appId.toString()];
          if (appData && appData.success) {
            const data = appData.data;
            if (data.type === 'game') { // fully unmatched by IGDB
              let parsedReleaseDate: string | null = null;
              if (data.release_date?.date) {
                const d = new Date(data.release_date.date);
                if (!Number.isNaN(d.getTime())) {
                  parsedReleaseDate = d.toISOString().split('T')[0];
                }
              }
              gameObj = {
                igdb_id: -appId,
                title: data.name,
                cover_url: data.header_image,
                release_date: parsedReleaseDate,
                genres: data.genres?.map((g: any) => g.description) || [],
                steam_app_id: appId,
                summary: data.short_description,
                platforms: ['PC (Steam)'],
                developer: data.developers?.length > 0 ? data.developers[0] : null,
                metacritic_score: data.metacritic?.score ?? null,
                metacritic_url: data.metacritic?.url ?? null,
              };
              unmatchedGames++;
            }
          } else {
            // A delisted game may still be present in the owned library.
            gameObj = { igdb_id: -appId, title: steamGame.name, steam_app_id: appId, platforms: ['PC (Steam)'] };
            unmatchedGames++;
          }
          // Pausa entre llamadas a la Store API de Steam para no agotar la cuota compartida
          await sleep(150);
        }

        if (gameObj) {
          // Using -steamAppId for Steam-only games in an IGDB DB.
          if (!igdbId) {
            gameObj.igdb_id = -appId;
          }
          resolvedGamesForCatalog.push(gameObj);

          userGamesUpserts.push({
            user_id: user.id,
            game_id: gameObj.igdb_id,
            steam_owned: true,
            steam_playtime_minutes: steamGame.playtime_forever || 0,
            steam_last_played_at: (steamGame.rtime_last_played && Number(steamGame.rtime_last_played) > 0) ? new Date(Number(steamGame.rtime_last_played) * 1000).toISOString() : null,
            steam_imported_at: new Date().toISOString()
            // Critical Rule 1: We DO NOT include status, rating, or comment here.
          });
        }
      }

      // The catalog is only written for games selected by the user at save time.
      allCatalogGames.push(...resolvedGamesForCatalog);
      allUserGames.push(...userGamesUpserts);
      resumeCursor += chunk.length;
    }

    const page = {
      done: resumeCursor === gamesToProcess.length, resumeAt: resumeCursor,
      catalogGames: allCatalogGames, userGames: allUserGames,
    };
    await supabase.rpc('save_steam_page', {
      p_job: jobId, p_cursor: cursor, p_next: resumeCursor,
      p_matched: matchedGames, p_unmatched: unmatchedGames, p_payload: page,
    }).throwOnError();
    return response(page);
  } catch (error: any) {
    console.error('Error steam-library-import', error.code ?? 'IMPORT_FAILED');
    
    const errMessage = error.message === 'PRIVATE_PROFILE' ? 'PRIVATE_PROFILE' : 'IMPORT_FAILED';
    return new Response(JSON.stringify({ error: errMessage }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: errMessage === 'PRIVATE_PROFILE' ? 403 : 500,
    });
  }
});
