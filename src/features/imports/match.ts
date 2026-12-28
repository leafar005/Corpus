import { igdb, wait } from '../catalog/api'
import { games, type Game } from '../catalog/model'
import { cardFields } from '../catalog/queries'
import type { Source } from './parser'

export type Entry = Source & {
  key: string
  game?: Game
  choices: Game[]
  selected: boolean
  steam?: { jobId?: string; appId: number; minutes: number; last: string | null; imported: string }
}
export type Progress = (message: string, current: number, total?: number) => void
export async function search(title: string, signal: AbortSignal) {
  const term = title
    .trim()
    .slice(0, 180)
    .replace(/[\\";\p{Cc}]/gu, ' ')
    .trim()
  if (!term) return []
  return games(await igdb('fields ' + cardFields + '; search "' + term + '"; limit 12;', signal)).filter(
    (g) => g.id > 0,
  )
}
export function choose(title: string, choices: Game[]) {
  if (choices.length === 1) return choices[0]
  const exact = choices.filter((game) => game.title.toLowerCase() === title.trim().toLowerCase())
  return exact.length === 1 ? exact[0] : undefined
}
export function initialSelection(entries: Entry[]) {
  const seen = new Set<number>()
  for (const entry of entries) {
    if (entry.game && !seen.has(entry.game.id)) {
      entry.selected = true
      seen.add(entry.game.id)
    }
  }
  return entries
}
export async function match(items: Source[], signal: AbortSignal, progress: Progress) {
  const ids = [...new Set(items.flatMap((r) => (r.id && r.id > 0 ? [r.id] : [])))]
  const byId = new Map<number, Game>()
  progress('Buscando en IGDB', 0, items.length)
  for (let i = 0; i < ids.length; i += 600) {
    signal.throwIfAborted()
    const wave = ids.slice(i, i + 600)
    const requests = []
    for (let j = 0; j < wave.length; j += 200) {
      const part = wave.slice(j, j + 200)
      requests.push(
        igdb('fields ' + cardFields + '; where id = (' + part.join(',') + '); limit ' + part.length + ';', signal),
      )
    }
    for (const rows of await Promise.all(requests)) for (const g of games(rows)) byId.set(g.id, g)
    progress('Buscando en IGDB', byId.size, items.length)
  }
  const unresolved = new Map<string, Entry[]>()
  let finished = 0
  const entries = items.map((r): Entry => {
    const game = r.id ? byId.get(r.id) : undefined
    const entry: Entry = { ...r, game, choices: [], selected: false, key: crypto.randomUUID() }
    if (game) finished++
    else {
      const name = r.title.toLowerCase()
      if (!unresolved.has(name)) unresolved.set(name, [])
      unresolved.get(name)!.push(entry)
    }
    return entry
  })
  const titles = [...unresolved]
  for (let i = 0; i < titles.length; i += 4) {
    if (i) await wait(260, signal)
    signal.throwIfAborted()
    await Promise.all(
      titles.slice(i, i + 4).map(async ([name, group]) => {
        const choices = await search(name, signal)
        const game = choose(name, choices)
        for (const entry of group) {
          entry.game = game
          entry.choices = choices
        }
        finished += group.length
        progress('Buscando en IGDB', finished, items.length)
      }),
    )
  }
  return initialSelection(entries)
}
