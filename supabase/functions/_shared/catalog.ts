import type { SupabaseClient } from "npm:@supabase/supabase-js@2.112.4";
import { igdbApiRequest, IGDB_FIELDS } from './igdb-client.ts';
import { quota } from './provider.ts';

type Named = { id: number; name: string };
type Title = {
  id: number; name: string; cover?: { image_id?: string }; first_release_date?: number;
  involved_companies?: { publisher?: boolean; developer?: boolean; company?: Named }[];
  category?: number; game_type?: number; parent_game?: number; version_parent?: number;
  platforms?: Named[]; genres?: Named[]; themes?: Named[]; game_modes?: Named[];
  player_perspectives?: Named[]; collection?: Named; collections?: Named[]; game_engines?: Named[];
  franchises?: Named[]; summary?: string; external_games?: { category: number; uid: string }[];
};

export const validId = (id: unknown): id is number =>
  typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && id <= 2147483647;

function rowFor(game: Title) {
  const names = (items?: Named[]) => items?.map(item => item.name).filter(Boolean) ?? [];
  const cover = game.cover?.image_id;
  const publisher = game.involved_companies?.find(c => c.publisher)?.company;
  const collection = game.collection ?? game.collections?.[0];
  const type = game.game_type ?? game.category ?? null;
  const steam = Number(game.external_games?.find(item => item.category === 1)?.uid);
  return {
    igdb_id: game.id, title: game.name.trim(),
    cover_url: cover && /^[a-z0-9_-]+$/i.test(cover)
      ? 'https://images.igdb.com/igdb/image/upload/t_cover_big/' + cover + '.jpg' : null,
    release_date: game.first_release_date
      ? new Date(game.first_release_date * 1000).toISOString().slice(0, 10) : null,
    summary: game.summary ?? null,
    developer: game.involved_companies?.find(c => c.developer)?.company?.name ?? null,
    publisher: publisher?.name ?? null, publisher_id: publisher?.id ?? null,
    category: type, game_type: type,
    parent_game: game.parent_game ?? null, version_parent: game.version_parent ?? null,
    genres: names(game.genres), platforms: names(game.platforms), themes: names(game.themes),
    game_modes: names(game.game_modes), player_perspectives: names(game.player_perspectives),
    collection: collection ? JSON.stringify(collection) : null,
    franchises: names(game.franchises), game_engines: names(game.game_engines),
    steam_app_id: validId(steam) ? steam : null,
  };
}

export function checkedRows(ids: number[], data: unknown) {
  if (!Array.isArray(data)) throw new Error('Invalid IGDB response');
  return ids.map(id => {
    const matches = data.filter(game => game?.id === id);
    if (!validId(id) || matches.length !== 1 || !matches[0].name?.trim()) {
      throw new Error('Missing or ambiguous IGDB identity');
    }
    return rowFor(matches[0]);
  });
}

export async function canonicalGames(db: SupabaseClient, owner: string | null, ids: number[]) {
  if (!ids.length || ids.length > 25 || !ids.every(validId)) throw new Error('Invalid IGDB ids');
  const reserve = quota(db, owner, 'igdb');
  await reserve();
  const fields = IGDB_FIELDS.replace(';', ', version_parent, involved_companies.publisher;');
  const result = await igdbApiRequest('games', fields + ' where id = (' + ids.join(',') + '); limit 25;');
  if (!result.ok) {
    if (result.status === 429) await reserve(new Response(null, { status: 429, headers: { 'Retry-After': result.retryAfter ?? '60' } }));
    throw new Error('IGDB unavailable');
  }
  return checkedRows(ids, result.data);
}

export function sameTitle(expected: string, actual: unknown) {
  const clean = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  return typeof actual === 'string' && !!clean(expected) && clean(expected) === clean(actual);
}

export function identifiesGame(html: string, title: string) {
  for (const script of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(script[1]);
      if (data?.['@type'] === 'VideoGame') return sameTitle(title, data.name);
    } catch { /* Skip unrelated malformed structured data. */ }
  }
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  return sameTitle(title, heading?.replace(/<[^>]*>/g, ''));
}
