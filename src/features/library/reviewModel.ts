import { number, str, statusLabels } from '../catalog/model'
import type { Row } from '../catalog/model'

export const statuses = ['wishlist', 'to_play', 'playing', 'beaten', 'completed', 'abandoned', 'on_hold'] as const
export type Status = (typeof statuses)[number]
export function statusOf(value: unknown): Status | undefined {
  const name = statusLabels[str(value).toLowerCase()]
  return statuses.find((key) => statusLabels[key] === name)
}
export const subratings = {
  rating_gameplay: 'Jugabilidad',
  rating_narrative: 'Narrativa',
  rating_soundtrack: 'Banda sonora',
  rating_visuals: 'Gráficos',
}
export const completionTypes: Record<string, string> = {
  none: 'Sin especificar',
  story: 'Historia',
  story_extras: 'Historia y extras',
  '100_percent': '100 %',
  endless: 'Sin fin',
  on_hold: 'En pausa',
}
export function effectiveRating(row: Row) {
  const values = Object.keys(subratings)
    .map((key) => number(row[key]))
    .filter((n): n is number => n !== undefined && n >= 1)
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : number(row.rating)
}
export function journalDate(row: Row) {
  return str(row.effective_date) || str(row.played_until) || str(row.played_from) || str(row.created_at)
}
function bounded(value: unknown, label: string, min: number, max: number, integer = false) {
  if (value == null || value === '') return null
  const n = number(value)
  if (n === undefined || n < min || n > max || (integer && !Number.isInteger(n)))
    throw new Error(label + ' fuera de rango.')
  return n
}
export function reviewPayload(owner: string, gameId: number, input: Row, previous?: Row, now = new Date()) {
  return validateReview(owner, gameId, input, previous, now, false)
}
export function importedReview(owner: string, gameId: number, input: Row, steamAppId?: number) {
  if (gameId < 0 && steamAppId !== -gameId) throw new Error('El identificador de Steam no es válido.')
  return validateReview(owner, gameId, input, undefined, new Date(), true)
}
function validateReview(
  owner: string,
  gameId: number,
  input: Row,
  previous: Row | undefined,
  now: Date,
  importing: boolean,
) {
  const status = statusOf(input.status)
  if (!owner || !Number.isSafeInteger(gameId) || gameId === 0 || (!importing && gameId < 0) || !status)
    throw new Error('Juego, estado o cuenta no válido.')
  const skip = !importing && (status === 'wishlist' || status === 'to_play')
  const clear = !importing && (status === 'wishlist' || (!previous && status === 'to_play'))
  const score = (value: unknown) => {
    if (skip) return null
    const n = bounded(value, 'Puntuación', 0, 10)
    return n != null && n >= 1 ? n : null
  }
  const ratings = Object.fromEntries(Object.keys(subratings).map((key) => [key, score(input[key])]))
  const playedFrom = skip ? null : str(input.played_from) || null
  const playedUntil = skip ? null : str(input.played_until) || null
  if (playedFrom && playedUntil && playedFrom > playedUntil)
    throw new Error('La fecha de inicio es posterior a la de fin.')
  const manual = str(input.review_date)
  const changed = previous && statusOf(previous.status) !== status
  const stamp = manual
    ? new Date(manual + 'T12:00:00').toISOString()
    : changed || (!previous && ['beaten', 'completed'].includes(status))
      ? now.toISOString()
      : null
  const replay = !skip && input.is_replay === true
  const hours = clear ? null : bounded(input.play_time_hours, 'Horas', 0, Number.MAX_SAFE_INTEGER)
  return {
    user_id: owner,
    game_id: gameId,
    status,
    ...ratings,
    rating: score(effectiveRating({ ...ratings, rating: input.rating })),
    comment: clear ? null : str(input.comment) || null,
    platform: clear ? null : str(input.platform) || null,
    completion_type: skip ? 'none' : str(input.completion_type) || 'none',
    progress_percent: skip ? null : bounded(input.progress_percent, 'Progreso', 0, 100, true),
    play_time_hours: hours || null,
    is_replay: replay,
    replay_number: replay ? bounded(input.replay_number ?? 1, 'Número de rejugada', 1, 100000, true) : null,
    played_from: playedFrom,
    played_until: playedUntil,
    partner_ids:
      clear || !Array.isArray(input.partner_ids) ? [] : [...new Set(input.partner_ids.map(str).filter(Boolean))],
    image_urls: clear || !Array.isArray(input.image_urls) ? [] : input.image_urls.map(str).filter(Boolean),
    ...(stamp ? { created_at: stamp, updated_at: stamp } : {}),
  }
}
