export type Row = Record<string, unknown>
export const object = (value: unknown): Row => typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Row : {}
export const rows = (value: unknown): Row[] => Array.isArray(value) ? value.filter(v => v && typeof v === 'object' && !Array.isArray(v)) : []
export const str = (v: unknown) => typeof v === 'string' && v.trim() && v !== 'null' ? v.trim() : ''
export function number(v: unknown) {
  if (typeof v !== 'number' && !(typeof v === 'string' && /^-?\d+(?:\.\d+)?$/.test(v))) return undefined
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}
export function gameId(value: unknown) {
  const id = number(typeof value === 'object' ? object(value).id ?? object(value).igdb_id : value)
  return id !== undefined && id !== 0 && Number.isSafeInteger(id) ? id : undefined
}
export function httpUrl(value: unknown) {
  try {
    const url = new URL(str(value))
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''
  } catch { return '' }
}
export function imageUrl(item: unknown, size: string) {
  const id = str(object(item).image_id) || str(item)
  return /^[a-zA-Z0-9_-]+$/.test(id) ? 'https://images.igdb.com/igdb/image/upload/t_' + size + '/' + id + '.jpg' : ''
}
// Las portadas guardadas ya incluyen el tamaño. Conserva intactas las de otros proveedores.
export function igdbImageSize(url: string, size: 'original' | '1080p' | 'cover_big_2x') {
  // Don't downsize an existing high-resolution cover.
  if (size === 'cover_big_2x' && !/\/t_(?:thumb|micro|cover_small(?:_2x)?|cover_big)\//.test(url)) return url
  return url.replace(/^(https?:\/\/images\.igdb\.com\/igdb\/image\/upload\/)t_\w+\//, '$1t_' + size + '/')
}
export function normalizeCoverUrl(url: string) {
  if (!url) return ''
  return url.replace(
    /^(https?:\/\/images\.igdb\.com\/igdb\/image\/upload\/)t_(?:thumb|micro|cover_small(?:_2x)?)\//,
    '$1t_cover_big/',
  )
}
// Clientes anteriores guardaban algunos campos JSON como texto dentro de la fila.
function fieldItems(value: unknown): unknown[] {
  let parsed = value
  const text = str(value)
  if (text.startsWith('[') || text.startsWith('{')) {
    try { parsed = JSON.parse(text) } catch { parsed = value }
  }
  if (Array.isArray(parsed)) return parsed
  return parsed == null ? [] : [parsed]
}
export const names = (value: unknown) => fieldItems(value).map(item => str(item) || str(object(item).name)).filter(Boolean)
export const refs = (value: unknown) => fieldItems(value).map(item => ({
  id: gameId(item), name: str(object(item).name) || str(item),
})).filter(item => item.name)
export function category(raw: Row, title: string) {
  const type = number(raw.game_type) ?? number(raw.category)
  if (type) return type
  if (/remake|resynced|reforged|kiwami|twin snakes|reloaded|\bpart i\b/i.test(title)) return 8
  if (/remaster|definitive edition|director's cut|redux|resurrected|anniversary edition|\bhd\b/i.test(title)) return 9
  if (/ultimate edition|game of the year|goty|royal edition|golden edition|complete edition|deluxe edition|(?:\d|:|-)\s+(?:the\s+)?(?:royal|golden)\s*$/i.test(title) ||
    (raw.version_parent && /\b(royal|golden)\b/i.test(title))) return 10
  if (raw.version_parent) return 11
  if (/dlc|expansion pass/i.test(title)) return 1
  if (/\bmod\b/i.test(title) || (raw.parent_game != null && /\bmod\b/i.test(str(raw.summary)))) return 5
  return raw.parent_game ? 1 : 0
}
export type Artwork = { url: string; typeId?: number; type: string; width?: number; height?: number; alpha: boolean }
export const artworkTypeLabels: Record<number, string> = {
  1: 'Artwork',
  2: 'Key art sin logo',
  3: 'Key art con logo',
  4: 'Arte conceptual',
  5: 'Logo (blanco)',
  6: 'Logo (negro)',
  7: 'Logo (color)',
  8: 'Infografía',
  9: 'Portada alternativa',
  10: 'Portada histórica',
  11: 'Portada cuadrada',
  12: 'Icono',
  13: 'Logo histórico',
  14: 'Icono histórico',
  15: 'Artwork histórico',
}
const nonBackdropTypes = new Set([5, 6, 7, 8, 9, 10, 11, 12, 13, 14])
function parseArtworks(value: unknown): Artwork[] {
  return fieldItems(value).flatMap((item): Artwork[] => {
    const url = imageUrl(item, '1080p')
    if (!url) return []
    const info = object(item)
    const rawType = info.artwork_type ?? info.image_type
    const typeId = gameId(rawType)
    const type = (typeId !== undefined ? artworkTypeLabels[typeId] : undefined) || str(object(rawType).name) || 'Ilustración'
    return [{
      url,
      typeId,
      type,
      width: number(info.width),
      height: number(info.height),
      alpha: Boolean(info.alpha_channel),
    }]
  })
}
function backdropScore(artwork: Artwork) {
  const { width, height, typeId } = artwork
  const ratio = width && height ? width / height : 0
  const shape = ratio >= 2.1 && ratio <= 4.5 ? 2 : ratio >= 1.5 ? 1 : 0
  const cleanPanoramic = shape === 2 && (typeId === undefined || typeId === 2 || typeId === 1 || typeId === 15) ? 1 : 0
  const typeRank = typeId === 2 ? 4 : typeId === 1 || typeId === 15 || typeId === undefined ? 3 : typeId === 3 ? 2 : 1
  return [cleanPanoramic, typeRank, shape, width ?? 0, height ?? 0]
}
function selectBackdrop(artworks: Artwork[]) {
  const candidates = artworks.filter((a) => {
    if (a.alpha) return false
    if (a.typeId !== undefined && nonBackdropTypes.has(a.typeId)) return false
    if (a.width && a.height && a.width <= a.height * 1.15) return false
    return true
  })
  if (!candidates.length) return ''
  return [...candidates].sort((a, b) => {
    const sa = backdropScore(a)
    const sb = backdropScore(b)
    for (let i = 0; i < sa.length; i++) {
      if (sb[i]! !== sa[i]!) return sb[i]! - sa[i]!
    }
    return 0
  })[0]!.url
}
export function parseGame(value: unknown) {
  const raw = object(value)
  const id = gameId(raw.igdb_id ?? raw.id)
  if (!id) return null
  const title = str(raw.title) || str(raw.name) || 'Juego sin título'
  const seconds = number(raw.first_release_date)
  const date = seconds === undefined ? Date.parse(str(raw.release_date)) : seconds * 1000
  const releaseAt = Number.isFinite(new Date(date).getTime()) ? new Date(date).toISOString() : ''
  const companies = rows(fieldItems(raw.involved_companies))
  const collections = refs(raw.collections)
  const unknownCompany = /^(desconocido|desarrollador desconocido|unknown)$/i
  const cleanCompany = (v: unknown) => {
    const s = str(v)
    return unknownCompany.test(s) ? '' : s
  }
  const company = (role: 'developer' | 'publisher') => {
    const entry = companies.find((c) => c[role]) ?? (role === 'developer' ? companies[0] : undefined)
    const info = object(entry?.company)
    return {
      name: cleanCompany(info.name) || cleanCompany(raw[role]),
      id: gameId(info.id ?? raw[role + '_id']),
    }
  }
  const artworks = parseArtworks(raw.artworks)
  return { id, title, raw, cover: normalizeCoverUrl(httpUrl(raw.cover_url)) || imageUrl(raw.cover, 'cover_big'),
    release: releaseAt.slice(0,10), releaseAt,
    summary: str(raw.summary), category: category(raw, title), developer: company('developer'), publisher: company('publisher'),
    genres: names(raw.genres), platforms: names(raw.platforms), themes: names(raw.themes), modes: names(raw.game_modes),
    perspectives: names(raw.player_perspectives), engines: names(raw.game_engines),
    screens: fieldItems(raw.screenshots).map(item => imageUrl(item, 'screenshot_big')).filter(Boolean),
    art: artworks.map(item => item.url),
    artworks,
    backdrop: selectBackdrop(artworks),
    videos: fieldItems(raw.videos).map(item => str(object(item).video_id) || str(item)).filter(id => /^[\w-]{11}$/.test(id)),
    collections: collections.length ? collections : refs(raw.collection).map(ref => ({ ...ref, id: ref.id ?? gameId(raw.collection_id) })),
    franchises: [...refs(raw.franchises), ...refs(raw.franchise)].filter((v, i, all) => all.findIndex(ref => ref.name === v.name) === i),
    websites: rows(raw.websites), parent: gameId(raw.parent_game), version: gameId(raw.version_parent), steam: gameId(raw.steam_app_id),
  }
}
// Un bundle histórico puede guardar el AppID de Steam en id y dejar igdb_id a null.
export function bundleGame(row: Row) {
  const steam = gameId(row.steam_app_id)
  if (steam && steam > 0 && row.igdb_id == null && (row.id == null || gameId(row.id) === steam)) {
    return parseGame({ ...row, igdb_id: -steam })
  }
  return parseGame(row)
}
export type Game = NonNullable<ReturnType<typeof parseGame>>
export function games(value: unknown): Game[] { return rows(value).map(parseGame).filter(g => g !== null) }
export const statusLabels: Record<string, string> = {
  wishlist: 'Wishlist', want: 'Wishlist', quiero: 'Wishlist', to_play: 'Por jugar', backlog: 'Por jugar', toplay: 'Por jugar', 'por jugar': 'Por jugar',
  playing: 'Jugando', jugando: 'Jugando', 'in progress': 'Jugando', beaten: 'Terminado', finished: 'Terminado', terminado: 'Terminado',
  completed: 'Platino', platino: 'Platino', abandoned: 'Abandonado', archived: 'Abandonado', dropped: 'Abandonado', abandonado: 'Abandonado',
  on_hold: 'En pausa', onhold: 'En pausa', 'on hold': 'En pausa', 'en pausa': 'En pausa', paused: 'En pausa', pausado: 'En pausa',
}
export function localizedUrl(value: unknown, localize: boolean) {
  const safe = httpUrl(value)
  if (!safe || !localize) return safe
  const url = new URL(safe)
  const host = url.hostname
  if (host === 'store.steampowered.com') {
    url.searchParams.set('l', 'spanish'); url.searchParams.set('cc', 'es')
  } else if (/(^|\.)(playstation|xbox|microsoft|epicgames)\.com$/.test(host)) {
    url.pathname = url.pathname.replace(
      /(^|\/)(en|es|fr|de|it|pt|ja|ko|zh)-[a-z]{2}(\/|$)/i,
      '$1' + (host.endsWith('epicgames.com') ? 'es-ES' : 'es-es') + '$3',
    )
  } else if (/(^|\.)nintendo\.com$/.test(host)) url.pathname = url.pathname.replace(/^\/(en-us|en-gb|us|uk)\//i, '/es-es/')
  else if (host === 'apps.apple.com') url.pathname = url.pathname.replace(/^\/[a-z]{2}\//i, '/es/')
  else if (/(^|\.)gog\.com$/.test(host)) url.pathname = url.pathname.replace(/^\/(en|de|fr|pl|ru|zh)(\/|$)/i, '/es$2')
  return url.href
}
