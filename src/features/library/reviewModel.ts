import { number, str, statusLabels } from '../catalog/model'
import type { Row } from '../catalog/model'

export const statuses = [
  'wishlist',
  'to_play',
  'playing',
  'beaten',
  'completed',
  'abandoned',
  'on_hold',
] as const
export const reviewStatuses = statuses.filter((s) => s !== 'completed')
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
  '100_percent': 'Platino',
  endless: 'Sin fin',
  on_hold: 'En pausa',
}
export function effectiveRating(row: Row) {
  const value = number(row.rating)
  return value != null && value >= 1 ? value : undefined
}

export function localDay(value: string | Date) {
  if (typeof value === 'string' && !value.includes('T')) return value
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
export function dateLimit(days: number, now = new Date()) {
  const limit = new Date(now)
  limit.setDate(limit.getDate() + days)
  return localDay(limit)
}
function checkDate(value: string, min: string, max: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    localDay(value + 'T12:00:00') !== value ||
    value < min ||
    value > max
  )
    throw new Error('Fecha fuera de rango.')
}
export function displayStatus(status: unknown, completion: unknown): Status | undefined {
  const code = statusOf(status)
  if (code === 'beaten' && completion === '100_percent') return 'completed'
  if (code === 'playing' && completion === 'on_hold') return 'on_hold'
  return code
}
export function reviewStatus(row: Row) {
  const code = displayStatus(row.status, row.completion_type)
  return code && statusLabels[code]
}
// Coincide con COALESCE(played_until, created_at) de la biblioteca.
// En caso de empate se respeta el orden de la consulta, incluso si el tipo está vacío.
export function completionByGame(entries: Row[]) {
  const latest = new Map<number, number>()
  const completion = new Map<number, string>()
  for (const entry of entries) {
    const id = Number(entry.game_id)
    const time = Date.parse(str(entry.played_until) || str(entry.created_at))
    const stamp = Number.isFinite(time) ? time : -Infinity
    if (latest.has(id) && stamp <= latest.get(id)!) continue
    latest.set(id, stamp)
    completion.set(id, str(entry.completion_type))
  }
  return completion
}
export function journalDate(row: Row) {
  return localDay(
    str(row.effective_date) || str(row.played_until) || str(row.played_from) || str(row.created_at),
  )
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
  const legacy = statusOf(input.status) === 'completed'
  const status = legacy ? 'beaten' : statusOf(input.status)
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
  if (!importing) {
    for (const day of [playedFrom, playedUntil]) if (day) checkDate(day, '2000-01-01', dateLimit(365, now))
    if (manual) checkDate(manual, '1970-01-01', dateLimit(1, now))
  }
  const old = statusOf(previous?.status)
  const changed = previous && (old === 'completed' ? 'beaten' : old) !== status
  const keepTime = manual && manual === localDay(str(previous?.created_at))
  const stamp = keepTime
    ? null
    : manual
      ? new Date(manual + 'T12:00:00').toISOString()
      : changed || (!previous && status === 'beaten')
        ? now.toISOString()
        : null
  const replay = !skip && input.is_replay === true
  const hours = clear ? null : bounded(input.play_time_hours, 'Horas', 0, Number.MAX_SAFE_INTEGER)
  return {
    user_id: owner,
    game_id: gameId,
    status,
    ...ratings,
    rating: score(input.rating),
    comment: clear ? null : str(input.comment) || null,
    platform: clear ? null : str(input.platform) || null,
    completion_type:
      skip || (!importing && status !== 'beaten' && input.completion_type === '100_percent')
        ? 'none'
        : legacy
          ? '100_percent'
          : str(input.completion_type) || 'none',
    progress_percent: skip ? null : bounded(input.progress_percent, 'Progreso', 0, 100, true),
    play_time_hours: hours || null,
    is_replay: replay,
    replay_number: replay ? bounded(input.replay_number ?? 1, 'Número de rejugada', 1, 100000, true) : null,
    played_from: playedFrom,
    played_until: playedUntil,
    partner_ids:
      clear || !Array.isArray(input.partner_ids)
        ? []
        : [...new Set(input.partner_ids.map(str).filter(Boolean))],
    image_urls: clear || !Array.isArray(input.image_urls) ? [] : input.image_urls.map(str).filter(Boolean),
    ...(stamp ? { created_at: stamp, updated_at: stamp } : {}),
  }
}
