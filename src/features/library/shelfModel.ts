import { parseGame, str, type Row } from '../catalog/model'
import { platforms } from './platforms'
import { completed } from './profileModel'

const aliases = new Map<string, string>()
for (const p of platforms) {
  for (const name of [p.id, p.label, p.short]) if (name) aliases.set(name.toLowerCase(), p.id)
}

const names: [RegExp, string][] = [
  [/playstation portable|\bpsp\b/, 'PSP'],
  [/vita/, 'PS Vita'],
  [/^psn$/, 'PS4'],
  [/^(playstation|psx)$/, 'PS1'],
  [/xbox series/, 'Xbox Series'],
  [/xbox one/, 'Xbox One'],
  [/xbox 360/, 'Xbox 360'],
  [/switch *2/, 'Nintendo Switch 2'],
  [/switch|^nintendo$/, 'Nintendo Switch'],
  [/wii *u/, 'Wii U'],
  [/wii/, 'Wii'],
  [/3ds/, 'Nintendo 3DS'],
  [/^(nintendo )?ds/, 'Nintendo DS'],
  [/game *cube/, 'GameCube'],
  [/nintendo 64/, 'N64'],
  [/super nintendo|super famicom|snes/, 'SNES'],
  [/nintendo entertainment|famicom|\bnes\b/, 'NES'],
  [/game boy advance|^gba$/, 'Game Boy Advance'],
  [/game boy/, 'Game Boy'],
  [/mega drive|genesis/, 'Mega Drive'],
  [/master system|mark iii/, 'Master System'],
  [/dreamcast/, 'Dreamcast'],
  [/vr|oculus|vive|quest|cardboard/, 'VR'],
  [/windows|^pc |^dos$/, 'PC'],
  [/\blinux\b/, 'Linux'],
  [/\bandroid\b/, 'Android'],
  [/\bios\b|iphone|ipad/, 'iOS'],
  [/steam/, 'Steam'],
  [/epic/, 'Epic Games'],
  [/origin/, 'EA App'],
  [/uplay/, 'Ubisoft Connect'],
  [/battlenet/, 'Battle.net'],
  [/mac|apple/, 'Mac'],
]
export function platformId(name: string) {
  const key = name.trim().toLowerCase()
  const ps = /\b(?:playstation|ps) *([1-5])\b/.exec(key)
  return aliases.get(key) ?? (ps ? 'PS' + ps[1] : names.find(([pattern]) => pattern.test(key))?.[1])
}
const stores = new Set(['PC', 'Steam', 'Epic Games', 'GOG', 'EA App', 'Ubisoft Connect', 'Battle.net'])
export function compatible(releases: string[], id: string) {
  return releases.some((release) => {
    const system = platformId(release)
    return system === id || (stores.has(id) && (system === 'PC' || system === 'Mac' || system === 'Linux'))
  })
}
export function shelfOptions(library: Row[], boxes: Row[]) {
  const owned = new Map<number, Set<string>>()
  for (const box of boxes) {
    const id = Number(box.game_id)
    const set = owned.get(id) ?? new Set<string>()
    set.add(platformId(str(box.platform_name)) ?? str(box.platform_name))
    owned.set(id, set)
  }
  return library.flatMap((row) => {
    if (!completed(row.status)) return []
    const g = parseGame(row.games)
    if (!g || g.id <= 0) return []
    const existing = owned.get(g.id) ?? new Set<string>()
    const suggested = new Set<string>()
    const id = platformId(str(row.platform))
    if (id) suggested.add(id)
    if (row.steam_owned) suggested.add('Steam')
    existing.forEach((system) => suggested.delete(system))
    return [{ game: g, existing, suggested }]
  })
}
