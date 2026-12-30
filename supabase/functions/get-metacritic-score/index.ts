import { quota, unavailable } from '../_shared/provider.ts';
import { validId, canonicalGames, identifiesGame } from '../_shared/catalog.ts';
// supabase/functions/get-metacritic-score/index.ts
//
// SCRAPER REAL DE METACRITIC (sin depender de la API de Steam)
// -------------------------------------------------------------
// Estrategia en 2 pasos:
//   1) RESOLVER el slug de metacritic a partir del título del juego,
//      usando el buscador público de metacritic.com/search/{query}/
//   2) SCRAPEAR la ficha del juego en metacritic.com/game/{slug}/
//      y extraer metascore, user score, y metadata.
//
// Parseo en cascada (de más a menos fiable):
//   a) JSON embebido tipo Next.js (<script id="__NEXT_DATA__">)
//   b) JSON-LD (<script type="application/ld+json">)
//   c) Fallback por regex sobre el texto plano visible

import { createClient } from "npm:@supabase/supabase-js@2.112.4";
import { corsHeadersForRequest, handleCorsPreflight } from "../_shared/cors.ts";

// ---------------------------------------------------------------------------
// 1. CONFIG: rotación de User-Agents realistas + jitter
// ---------------------------------------------------------------------------

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
];

function randomUserAgent(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function delay(ms: number): Promise<void> {
  return new Promise((res) => setTimeout(res, ms));
}

// Jitter moderado para no quemar la IP pero sin impactar UX (300ms–800ms)
function jitter(): Promise<void> {
  const ms = Math.floor(Math.random() * 500) + 300;
  return delay(ms);
}

function buildHeaders(userAgent: string): HeadersInit {
  return {
    'User-Agent': userAgent,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
    'Cache-Control': 'no-cache',
    'Referer': 'https://www.metacritic.com/',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'same-origin',
  };
}

function makeLogger(service: string) {
  return (level: 'INFO' | 'WARN' | 'ERROR', message: string, meta: Record<string, unknown> = {}) => {
    console.log(JSON.stringify({ timestamp: new Date().toISOString(), level, service, message, ...meta }));
  };
}
const log = makeLogger('get-metacritic-score');

// ---------------------------------------------------------------------------
// 2. SLUGIFICADO de respaldo
// ---------------------------------------------------------------------------

function slugifyTitle(title: string): string {
  return title
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quita acentos
    .toLowerCase()
    .replace(/[:''"®™]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// ---------------------------------------------------------------------------
// 3. DETECCIÓN DE BLOQUEO (Cloudflare challenge / rate limit)
// ---------------------------------------------------------------------------

function detectBlocked(status: number, html: string): string | null {
  if (status === 403) return 'HTTP 403 - probablemente bloqueado por Cloudflare';
  if (status === 429) return 'HTTP 429 - rate limited, hay que bajar la frecuencia';
  const lower = html.slice(0, 3000).toLowerCase();
  if (
    lower.includes('just a moment') ||
    lower.includes('cf-browser-verification') ||
    lower.includes('checking your browser')
  ) {
    return 'Cloudflare challenge page detectada en el body';
  }
  return null;
}

// ---------------------------------------------------------------------------
// 4. Cada salida consume cuota. Tras 429 se informa del bloqueo a todas las instancias.
async function fetchPage(url: string, reserve: ReturnType<typeof quota>) {
  const res = await fetch(url, {
    headers: buildHeaders(randomUserAgent()), signal: AbortSignal.timeout(8000), redirect: 'error',
  });
  await reserve(res);
  return { status: res.status, html: await res.text() };
}

// 5. RESOLVER SLUG a partir del título, usando el buscador de metacritic
// ---------------------------------------------------------------------------

interface SearchResult {
  slug: string;
  title: string;
  url: string;
}

async function searchMetacriticSlug(gameTitle: string, reserve: ReturnType<typeof quota>): Promise<SearchResult | null> {
  const query = encodeURIComponent(gameTitle.trim());
  const searchUrl = `https://www.metacritic.com/search/${query}/`;

  await jitter();
  const { status, html } = await fetchPage(searchUrl, reserve);

  const blocked = detectBlocked(status, html);
  if (blocked) {
    log('ERROR', 'Bloqueado al buscar slug', { gameTitle, status, blocked });
    throw new Error(`Metacritic bloqueó la búsqueda: ${blocked}`);
  }

  let searchArea = html;
  const resultsStart = html.indexOf('c-search-results');
  if (resultsStart > -1) {
    searchArea = html.slice(resultsStart);
  }

  // Buscamos enlaces a fichas de juego: /game/{slug}/
  const linkPattern = /href="\/game\/([a-z0-9-]+)\/?"/gi;
  const candidates: string[] = [];
  let match;
  while ((match = linkPattern.exec(searchArea)) !== null) {
    if (!candidates.includes(match[1])) candidates.push(match[1]);
  }

  if (candidates.length === 0) {
    log('WARN', 'Sin candidatos de slug en la búsqueda', { gameTitle, htmlLength: html.length });
    return null;
  }

  // El primer resultado es normalmente el más relevante
  const bestSlug = candidates[0];
  return {
    slug: bestSlug,
    title: gameTitle,
    url: `https://www.metacritic.com/game/${bestSlug}/`,
  };
}

// ---------------------------------------------------------------------------
// 6. PARSEO EN CASCADA de la ficha del juego
// ---------------------------------------------------------------------------

interface MetacriticData {
  slug: string;
  url: string;
  metascore: number | null;
  metascore_label: string | null; // "Universal Acclaim", "Generally Favorable", etc.
  critic_review_count: number | null;
  user_score: number | null;
  user_rating_count: number | null;
  parse_strategy: 'next_data' | 'json_ld' | 'regex_fallback' | 'none';
}

function deepFindAll(obj: unknown, key: string, results: unknown[] = []): unknown[] {
  if (obj === null || typeof obj !== 'object') return results;
  if (key in (obj as Record<string, unknown>)) {
    results.push((obj as Record<string, unknown>)[key]);
  }
  for (const k of Object.keys(obj as Record<string, unknown>)) {
    deepFindAll((obj as Record<string, unknown>)[k], key, results);
  }
  return results;
}

function deepFindScoreSummary(json: unknown, key: string): any {
  const candidates = deepFindAll(json, key);
  return candidates.find(
    (c) => c !== null && typeof c === 'object' && typeof (c as any).score === 'number',
  ) ?? null;
}

function tryParseNextData(html: string): Partial<MetacriticData> | null {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    const json = JSON.parse(m[1]);
    const critic = deepFindScoreSummary(json, 'criticScoreSummary');
    const user = deepFindScoreSummary(json, 'userScoreSummary');

    if (!critic && !user) return null;

    return {
      metascore: critic ? critic.score : null,
      user_score: user ? user.score : null,
      critic_review_count: typeof critic?.reviewCount === 'number' ? critic.reviewCount : null,
      user_rating_count: typeof user?.reviewCount === 'number' ? user.reviewCount : null,
      metascore_label: typeof critic?.label === 'string' ? critic.label : null,
      parse_strategy: 'next_data',
    };
  } catch (e) {
    log('WARN', 'Fallo parseando __NEXT_DATA__ como JSON', { error: String(e) });
    return null;
  }
}

function tryParseJsonLd(html: string): Partial<MetacriticData> | null {
  const scripts = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  for (const s of scripts) {
    try {
      const json = JSON.parse(s[1]);
      const rating = json.aggregateRating;
      // El campo real es "reviewCount", no "ratingCount".
      const reviewCount = Number(rating?.reviewCount ?? 0);
      if (rating && rating.ratingValue != null && reviewCount >= 4) {
        return {
          metascore: Math.round(parseFloat(rating.ratingValue)),
          critic_review_count: reviewCount || null,
          parse_strategy: 'json_ld',
        };
      }
    } catch {
      continue;
    }
  }
  return null;
}

function tryParseRegexFallback(html: string): Partial<MetacriticData> | null {
  // Metascore: demasiado propenso a falsos positivos, lo desactivamos aquí.
  // Solo confiamos en next_data / json_ld para el número de crítica.
  const userScoreMatch = html.match(/User [Ss]core[\s\S]{0,80}?(\d{1,2}(?:\.\d)?)/);
  const userCountMatch = html.match(/Based on ([\d,]+) User Ratings?/i);

  if (!userScoreMatch) return null;

  return {
    user_score: parseFloat(userScoreMatch[1]),
    user_rating_count: userCountMatch ? parseInt(userCountMatch[1].replace(/,/g, '')) : null,
    parse_strategy: 'regex_fallback',
  };
}

function scrapeMetacriticGame(
  slug: string,
  url: string,
  prefetched: { status: number; html: string },
): MetacriticData {
  const { status, html } = prefetched;

  const blocked = detectBlocked(status, html);
  if (blocked) {
    log('ERROR', 'Bloqueado al scrapear ficha de juego', { slug, status, blocked });
    throw new Error(`Metacritic bloqueó el scraping de la ficha: ${blocked}`);
  }
  if (status === 404) {
    throw new Error(`Ficha no encontrada (404) para el slug "${slug}"`);
  }



  const base: MetacriticData = {
    slug,
    url,
    metascore: null,
    metascore_label: null,
    critic_review_count: null,
    user_score: null,
    user_rating_count: null,
    parse_strategy: 'none',
  };

  // Ejecutamos SIEMPRE las tres, en orden de fiabilidad
  const nextData = tryParseNextData(html);
  const jsonLd = tryParseJsonLd(html);
  const fallback = tryParseRegexFallback(html);
  const results = [nextData, jsonLd, fallback];

  const merged: MetacriticData = { ...base };
  let metascoreStrategy: MetacriticData['parse_strategy'] = 'none';
  let userScoreStrategy: MetacriticData['parse_strategy'] = 'none';

  for (const r of results) {
    if (!r) continue;
    if (merged.metascore === null && r.metascore != null) {
      merged.metascore = r.metascore;
      merged.metascore_label = r.metascore_label ?? merged.metascore_label;
      merged.critic_review_count = r.critic_review_count ?? merged.critic_review_count;
      metascoreStrategy = r.parse_strategy!;
    }
    if (merged.user_score === null && r.user_score != null) {
      let score = r.user_score;
      if (score > 10) score = score / 10;
      merged.user_score = score;
      merged.user_rating_count = r.user_rating_count ?? merged.user_rating_count;
      userScoreStrategy = r.parse_strategy!;
    }
  }

  // Si NINGÚN campo se resolvió, es 'none' de verdad
  merged.parse_strategy = metascoreStrategy !== 'none' ? metascoreStrategy
                          : userScoreStrategy !== 'none' ? userScoreStrategy
                          : 'none';

  if (results.every((r) => r === null)) {
    log('ERROR', 'Ninguna estrategia de parseo encontró datos', { slug });
  } else {
    log('INFO', 'Parseo exitoso', { slug, metascoreStrategy, userScoreStrategy });
  }

  return merged;
}

// ---------------------------------------------------------------------------
// 7. HANDLER PRINCIPAL
// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  const corsHeaders = corsHeadersForRequest(req);

  let cached: unknown;
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new Error('No authorization header provided');

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authError } = await supabaseUser.auth.getUser();
    if (authError || !user) throw new Error('Unauthorized');

    const body = await req.json();
    const gameId = Number(body?.gameId);
    if (!validId(gameId)) return Response.json({ error: 'Invalid gameId' }, { headers: corsHeaders, status: 400 });
    const db = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: row } = await db.from('games')
      .select('title,metacritic_score,metacritic_user_score,metacritic_url,metacritic_updated_at,metacritic_critic_count,metacritic_user_rating_count')
      .eq('igdb_id', gameId).maybeSingle().throwOnError();

    if (row && (row.metacritic_score != null || row.metacritic_user_score != null)) {
      cached = {
        metascore: row.metacritic_score, user_score: row.metacritic_user_score,
        url: row.metacritic_url, critic_review_count: row.metacritic_critic_count,
        user_rating_count: row.metacritic_user_rating_count,
      };
      const age = Date.now() - Date.parse(row.metacritic_updated_at);
      if (age >= 0 && age < 30 * 86400000) return Response.json(cached, { headers: corsHeaders });
    }
    const reserve = quota(db, user.id, 'metacritic');
    await reserve();
    const title = row?.title ?? (await canonicalGames(db, user.id, [gameId]))[0].title;
    // The client cannot choose a slug. Verify the destination as well as the game ID.
    let slug = slugifyTitle(title);
    if (!slug) throw new Error('Empty slug');
    let url = 'https://www.metacritic.com/game/' + slug + '/';
    let page = await fetchPage(url, reserve);
    if (page.status === 404) {
      await reserve();
      const entry = await searchMetacriticSlug(title, reserve);
      if (!entry || entry.slug === slug) throw new Error('Match not found');
      slug = entry.slug;
      url = entry.url;
      await reserve();
      page = await fetchPage(url, reserve);
    }
    if (page.status !== 200 || !identifiesGame(page.html, title)) throw new Error('Unconfirmed identity');
    const data = scrapeMetacriticGame(slug, url, page);
    if (data.parse_strategy === 'none' || data.parse_strategy === 'regex_fallback' ||
        (data.metascore == null && data.user_score == null) ||
        (data.metascore != null && (!Number.isFinite(data.metascore) || data.metascore < 0 || data.metascore > 100)) ||
        (data.user_score != null && (!Number.isFinite(data.user_score) || data.user_score < 0 || data.user_score > 100))) {
      throw new Error('No reliable scores');
    }
    if (row) {
      const patch = {
        metacritic_slug: slug,
        metacritic_url: url,
        metacritic_updated_at: new Date().toISOString(),
        metacritic_score: data.metascore ?? undefined,
        metacritic_user_score: data.user_score ?? undefined,
        metacritic_critic_count: data.critic_review_count ?? undefined,
        metacritic_user_rating_count: data.user_rating_count ?? undefined,
      };
      await db.from('games').update(patch).eq('igdb_id', gameId).eq('title', title).throwOnError();
    }
    return Response.json(data, { headers: corsHeaders });
  } catch (error) {
    return unavailable(error, corsHeaders, cached);
  }
});
