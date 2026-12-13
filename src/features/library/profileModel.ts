import type { Row, Game } from '../catalog/model'
import { number, parseGame, str } from '../catalog/model'
import { effectiveRating, statusOf } from './reviewModel'
export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export function levelProgress(xp: number) {
  const level = Math.max(1, Math.floor((1 + Math.sqrt(1 + Math.max(0, xp) / 12.5)) / 2))
  return { level, current: Math.max(0, xp - 50 * level * (level - 1)), required: 100 * level }
}
export const completed = (status: unknown) => ['beaten', 'completed'].includes(statusOf(status) ?? '')
export function finishedGames(records: Row[], entries: Row[]) {
  const result = new Map<number, Game>()
  for (const row of [...entries, ...records]) {
    const game = parseGame(row.games)
    if (completed(row.status) && game) result.set(game.id, game)
  }
  return [...result.values()]
}
export function milestone(row: Row) {
  const explicit = number(row.saga_target)
  const id = str(row.id)
  if (explicit && explicit > 1) return explicit
  if (id === 'lone_wolf') return 50
  const suffix = /_(\d+)$/.exec(id)
  if (suffix) return Number(suffix[1])
  return (
    ({ zelda_all: 7, fromsoftware_all: 7, mario_all: 15, dark_souls_all: 3 } as Record<string, number>)[id] ??
    explicit ??
    1
  )
}
export function histogram(library: Row[], entries: Row[]) {
  const ratings = new Map<number, number>()
  for (const row of [...entries].reverse()) {
    const value = effectiveRating(row)
    if (value && value >= 1) ratings.set(Number(row.game_id), value)
  }
  for (const row of library) {
    const value = number(row.rating)
    if (value && value >= 1 && !ratings.has(Number(row.game_id))) ratings.set(Number(row.game_id), value)
  }
  const bins = Array<number>(10).fill(0)
  for (const value of ratings.values()) {
    const index = Math.max(0, Math.min(9, Math.round(value) - 1))
    bins[index] = (bins[index] ?? 0) + 1
  }
  return bins
}
export function genreStats(records: Row[], year: string) {
  const byGenre = new Map<string, { hours: number; games: Set<number> }>()
  for (const row of records) {
    const date = str(row.last_played_at) || str(row.updated_at)
    if (!date || (year && !date.startsWith(year)) || !completed(row.status)) continue
    const game = parseGame(row.games)
    if (!game) continue
    for (const genre of game.genres.filter((g) => g.toLowerCase() !== 'indie')) {
      const stat = byGenre.get(genre) ?? { hours: 0, games: new Set<number>() }
      if (!stat.games.has(game.id)) {
        stat.games.add(game.id)
        stat.hours += number(row.play_time_hours) ?? 0
      }
      byGenre.set(genre, stat)
    }
  }
  return [...byGenre.entries()]
    .sort((a, b) => b[1].hours - a[1].hours || b[1].games.size - a[1].games.size || a[0].localeCompare(b[0]))
    .slice(0, 6)
}
