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
// PostgreSQL conserva microsegundos. Date.parse trunca los tres últimos dígitos.
export function createdAt(row: Row) {
  const value = str(row.created_at)
  if (!Number.isFinite(Date.parse(value))) return -Infinity
  const fraction = /\.(\d+)/.exec(value)?.[1] ?? ''
  return Date.parse(value) * 1000 + Number(fraction.padEnd(6, '0').slice(3, 6))
}

// La fecha de la partida pertenece al diario. La referencia del juego es
// una reseña completa, incluidos sus valores nulos. Desempate igual que en SQL.
export function latestByGame(entries: Row[]) {
  const latest = new Map<number, Row>()
  for (const row of entries) {
    const id = Number(row.game_id)
    if (!Number.isSafeInteger(id)) continue
    const previous = latest.get(id)
    if (previous) {
      const created = createdAt(row)
      const prior = createdAt(previous)
      if (created < prior ||
        (created === prior && str(row.id) <= str(previous.id))) continue
    }
    latest.set(id, row)
  }
  return latest
}

export function referenceGames(list: Row[], entries: Row[]) {
  const latest = latestByGame(entries)
  return list.map((game): Row => {
    const review = latest.get(Number(game.game_id))
    if (!review) return game
    return {
      ...game,
      status: review.status ?? game.status,
      completion_type: review.completion_type,
      rating: effectiveRating(review),
      platform: review.platform,
      play_time_hours: review.play_time_hours,
      last_played_at: str(review.played_until) || str(review.created_at),
      updated_at: review.created_at,
    }
  })
}

export function matchesStatus(code: Status | undefined, filter: string) {
  return !filter || code === filter || (filter === 'beaten' && code === 'completed') ||
    (filter === 'playing' && code === 'on_hold')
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
export function reviewPayload(owner: string, gameId: number, input: Row, previous?: Row, now = new Date(), steamAppId?: number) {
  if (gameId < 0 && steamAppId !== -gameId) throw new Error('El identificador de Steam no es válido.')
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
  if (!owner || !Number.isSafeInteger(gameId) || gameId === 0 || !status)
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
  const imageUrls =
    clear || !Array.isArray(input.image_urls) ? [] : input.image_urls.map(str).filter(Boolean)
  if (!importing && imageUrls.length > maxReviewPhotos) {
    throw new Error('Puedes adjuntar hasta ' + maxReviewPhotos + ' fotos por reseña.')
  }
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
    image_urls: imageUrls,
    ...(stamp ? { created_at: stamp } : {}),
  }
}
export const maxReviewPhotos = 4

// Las reseñas importadas pueden incluir datos que el editor no muestra.
// En los estados sin puntuación solo se escriben los controles visibles.
export function reviewChanges(previous: Row, payload: Row, touched: ReadonlySet<string>) {
  const unchanged = statusOf(previous.status) === payload.status
  const wishlist = unchanged && payload.status === 'wishlist'
  const pending = unchanged && payload.status === 'to_play'
  return Object.fromEntries(Object.entries(payload).filter(([key, value]) => {
    if (key === 'user_id' || key === 'game_id') return false
    if (key !== 'created_at') {
      if (wishlist) return false
      if (pending && !touched.has(key)) return false
    }
    return JSON.stringify(previous[key]) !== JSON.stringify(value)
  }))
}

export function discardsReviewData(previous: Row | undefined, next: Status) {
  if (!previous || statusOf(previous.status) === next || !['wishlist', 'to_play'].includes(next)) return false
  const hidden = ['rating', ...Object.keys(subratings), 'progress_percent', 'played_from', 'played_until', 'replay_number']
  if (next === 'wishlist') hidden.push('comment', 'platform', 'play_time_hours', 'partner_ids', 'image_urls')
  return Boolean(previous.is_replay || (previous.completion_type && previous.completion_type !== 'none')) ||
    hidden.some(key => Array.isArray(previous[key]) ? previous[key].length > 0 : previous[key] != null)
}
