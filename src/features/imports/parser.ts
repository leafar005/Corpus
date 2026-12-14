import { object, rows, type Row } from '../catalog/model'
import { statusOf, type Status } from '../library/reviewModel'

export const maxBytes = 25 * 1024 * 1024
export type Source = {
  title: string
  id?: number
  year?: number
  date?: string
  review: Row & { status: Status }
}

const utf8 = new TextDecoder('utf-8', { fatal: true })
const upper = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ'
function decode(bytes: Uint8Array) {
  try {
    return utf8.decode(bytes)
  } catch {
    return new TextDecoder('windows-1252')
      .decode(bytes)
      .replace(/[\x80-\x9f]/g, (c) => upper[c.charCodeAt(0) - 128]!)
  }
}
function repair(text: string) {
  if (!/(Ã.|Â.|â[\u0080-\u00bf€‘-…™]|ðŸ)/.test(text)) return text
  return text.replace(/[\p{ASCII}\x80-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]+/gu, (part) => {
    const bytes = Uint8Array.from(part, (c) => (c.charCodeAt(0) <= 255 ? c.charCodeAt(0) : 128 + upper.indexOf(c)))
    try {
      return utf8.decode(bytes)
    } catch {
      return part
    }
  })
}
function cell(v: unknown) {
  return typeof v === 'number' || typeof v === 'string' ? String(v).trim() : ''
}
function optional(v: string) {
  return v && v !== 'nan' && v !== 'null' ? v : null
}
function decimal(v: unknown) {
  const s = cell(v).replace(',', '.')
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return undefined
  const n = Number(s)
  return Number.isFinite(n) ? n : undefined
}
function integer(v: unknown) {
  const n = decimal(cell(v).split('.')[0])
  return Number.isSafeInteger(n) ? n : undefined
}
function iso(v: unknown) {
  const s = cell(v)
  if (!/^\d{4}-\d\d-\d\d(?:[Tt ].*)?$/.test(s)) return undefined
  const d = new Date(s.length === 10 ? s + 'T00:00:00' : s)
  return Number.isFinite(d.getTime()) ? d.toISOString() : undefined
}
function timestamp(v: unknown) {
  const n = decimal(v)
  if (n === undefined) return iso(v)
  const date = new Date(Math.trunc(n) * (n > 9999999999 ? 1 : 1000))
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined
}
function completion(v: string) {
  if (['100_percent', '100%', '100', 'platinum', 'platino', 'completed'].includes(v)) return '100_percent'
  if (['story', 'main', 'historia'].includes(v)) return 'story'
  return 'none'
}
function normalize(r: Row): Source | undefined {
  const title = repair(cell(r.title))
  if (!title) return
  const score = decimal(r.rating) ?? 0
  const hours = decimal(r.hours) ?? 0
  const type = optional(cell(r.completion).toLowerCase())
  return {
    title,
    id: integer(r.id),
    year: integer(r.year),
    date: iso(r.date),
    review: {
      status: statusOf(cell(r.status)) ?? 'wishlist',
      rating: score > 0 && score <= 100 ? (score > 10 ? score / 10 : score) : null,
      comment: optional(repair(cell(r.comment))),
      platform: optional(repair(cell(r.platform)).toLowerCase()),
      play_time_hours: hours > 0 && hours <= Number.MAX_SAFE_INTEGER ? hours : null,
      completion_type: type ? completion(type) : null,
    },
  }
}

const aliases = {
  title: ['title', 'name', 'game', 'juego', 'titulo', 'título'],
  id: ['igdb_id', 'id'],
  year: ['release_year', 'year'],
  status: ['status', 'estado'],
  rating: ['rating', 'nota', 'score'],
  comment: ['comment', 'review', 'reseña'],
  platform: ['platform', 'plataforma'],
  hours: ['play_time_hours', 'hours', 'time', 'horas'],
  completion: ['completion_type', 'completion'],
  date: ['date_added', 'created_at', 'date'],
}
function* records(text: string) {
  const header = text.split('\n', 1)[0] ?? ''
  const delimiter =
    header.includes(';') && !header.includes(',')
      ? ';'
      : header.includes('\t') && !header.includes(',')
        ? '\t'
        : ','
  let line: string[] = [],
    value = '',
    quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (c === '"' && (quoted || !value)) {
      if (quoted && text[i + 1] === '"') {
        value += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && (c === delimiter || c === '\n')) {
      line.push(value)
      value = ''
      if (c === '\n') {
        yield line
        line = []
      }
    } else value += c
  }
  if (quoted) throw new Error('Falta cerrar una comilla en el CSV.')
  if (value || line.length) yield [...line, value]
}
function* csv(text: string) {
  const lines = records(text.replace(/\r\n?/g, '\n'))
  const first = lines.next()
  if (first.done) return
  const headers = first.value.map((h) => repair(h.trim()).toLowerCase())
  const columns = Object.entries(aliases).map(([name, names]) => {
    let index = names.map((n) => headers.indexOf(n)).find((i) => i >= 0)
    if (name === 'title' && index === undefined) {
      if (headers.length !== 1)
        throw new Error('Falta la columna de título. Usa title, name, game, juego o título.')
      index = 0
    }
    return [name, index] as const
  })
  for (const line of lines) {
    const values: Row = {}
    for (const [name, index] of columns) if (index !== undefined) values[name] = line[index]
    const source = normalize(values)
    if (source) yield source
  }
}

// Read only response bodies. Headers, cookies and user records never leave the worker.
function* pages(input: unknown) {
  const entries = object(object(input).log).entries
  if (!Array.isArray(entries)) {
    yield* rows(Array.isArray(input) ? input : [input])
    return
  }
  for (const entry of rows(entries)) {
    const content = object(object(entry.response).content)
    if (typeof content.text !== 'string') continue
    try {
      const body =
        content.encoding === 'base64'
          ? utf8.decode(Uint8Array.from(atob(content.text), (c) => c.charCodeAt(0)))
          : content.text
      const page: unknown = JSON.parse(body)
      yield object(page)
    } catch {
      /* HAR may also contain images, HTML or incomplete responses. */
    }
  }
}
function* stash(text: string) {
  let input: unknown
  try {
    input = JSON.parse(text)
  } catch {
    throw new Error('El archivo JSON o HAR está incompleto o dañado.')
  }
  const latest = new Map<number, { modified: number; game: Row; review: Row }>()
  for (const page of pages(input)) {
    for (const item of Array.isArray(page.items) ? rows(page.items) : [page]) {
      if (!item.review || typeof item.review !== 'object' || Array.isArray(item.review)) continue
      const game = object(item.game)
      const review = object(item.review)
      const id = decimal(game.id ?? game.igdb_id)
      if (id === undefined || !Number.isSafeInteger(id)) continue
      const modified = timestamp(review.modificationDate)
      const time = modified ? Date.parse(modified) : 0
      if ((latest.get(id)?.modified ?? -Infinity) < time) latest.set(id, { modified: time, game, review })
    }
  }
  for (const [id, { game, review: r }] of latest) {
    let hours = r.played_time
    for (const detail of rows(r.detailInfo)) {
      const seconds = decimal(detail.seconds) ?? 0
      if (detail.type === 'playingTime' && seconds > 0) hours = (seconds / 3600).toFixed(1)
    }
    const markers = Array.isArray(r.markers) ? r.markers : []
    const source = normalize({
      id,
      title: game.name ?? game.title ?? 'Desconocido',
      year: timestamp(game.firstReleaseDate ?? game.first_release_date)?.slice(0, 4),
      status: r.status ?? 'abandoned',
      rating: r.ratingFloat ?? r.rating ?? r.score,
      comment: r.comment ?? r.review,
      platform: object(r.platform).name,
      hours,
      completion: markers.includes('completionists')
        ? '100_percent'
        : markers.includes('beaten')
          ? 'story'
          : (r.completion_type ?? 'none'),
      date: timestamp(r.modificationDate ?? r.created_at)?.slice(0, 10),
    })
    if (source) yield source
  }
}
export function parse(bytes: Uint8Array, name: string) {
  if (bytes.byteLength > maxBytes) throw new Error('El archivo supera el límite de 25 MiB.')
  const text = decode(bytes).replace(/^\uFEFF/, '')
  return /\.csv$/i.test(name) ? csv(text) : stash(text)
}
