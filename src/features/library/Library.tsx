import {
  IconAdjustmentsHorizontal,
  IconBooks,
  IconDeviceGamepad2,
  IconLibrary,
  IconLayoutGrid,
} from '@tabler/icons-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { SectionNav } from '../../ui/SectionNav'
import { useAccount } from '../account/AccountLayout'
import { PrivateEntry } from '../account/AccountPages'
import { Read, useRead } from '../catalog/CatalogUI'
import { GameGrid } from '../catalog/GameGrid'
import { filterOptions } from '../catalog/filterOptions'
import { parseGame, statusLabels, str, number } from '../catalog/model'
import type { Row, Game } from '../catalog/model'
import { library, reviews } from './data'
import { Shelf } from './Shelf'
import { Groups } from './Groups'
import { statuses, statusOf, completionTypes } from './reviewModel'
import s from './library.module.css'

const views = [
  ['activos', 'En curso y por jugar', IconDeviceGamepad2],
  ['biblioteca', 'Mi biblioteca', IconLibrary],
  ['estanteria', 'Estantería', IconBooks],
  ['colecciones', 'Colecciones', IconLayoutGrid],
] as const

const filters = {
  platforms: 'Plataforma',
  genres: 'Género',
  themes: 'Temática',
  modes: 'Modo de juego',
  perspectives: 'Perspectiva',
  category: 'Categoría',
}
const keys = Object.keys(filters) as (keyof typeof filters)[]
const orders = {
  recent: 'Recientes',
  played: 'Última partida',
  name: 'Título',
  rating: 'Mi nota',
  release: 'Lanzamiento',
  critic: 'Metacritic',
}

function values(game: Game, key: keyof typeof filters) {
  if (key !== 'category') return game[key]
  return [filterOptions.game_type.find(([code]) => code === game.category)?.[1] ?? 'Otros']
}
function buildIndex(list: Row[], active: boolean) {
  const data = list.flatMap((row) => {
    const game = parseGame(row.games)
    const code = statusOf(row.status)
    return game && (!active || code === 'playing' || code === 'to_play') ? [{ game, row, code }] : []
  })
  const badges = new Map(
    data.map(({ game, row, code }) => [game.id, { status: code || str(row.status), rating: number(row.rating) }]),
  )
  const options = keys.map((key) => ({
    key,
    items: [...new Set(data.flatMap(({ game }) => values(game, key)))].sort((a, b) => a.localeCompare(b, 'es')),
  }))
  return { data, badges, options }
}

// TanStack Query replaces the immutable row array on edits and account changes.
// Keep parsed games and filter options only while the matching array remains cached.
const allGames = new WeakMap<Row[], ReturnType<typeof buildIndex>>()
const activeGames = new WeakMap<Row[], ReturnType<typeof buildIndex>>()
function libraryIndex(list: Row[], active: boolean) {
  const cache = active ? activeGames : allGames
  const existing = cache.get(list)
  if (existing) return existing
  const index = buildIndex(list, active)
  cache.set(list, index)
  return index
}
export function LibraryGrid({ list, owner, active = false }: { list: Row[]; owner: string; active?: boolean }) {
  const [needle, setNeedle] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('recent')
  const [reverse, setReverse] = useState(false)
  const [selected, setSelected] = useState<Partial<Record<keyof typeof filters, string[]>>>({})
  const history = useRead(
    'profile-reviews',
    [owner],
    (signal) => reviews(owner, signal),
    active || status === 'completed',
  )
  const completion = new Map<number, string>()
  for (const entry of history.data ?? []) {
    const id = Number(entry.game_id)
    if (entry.completion_type && !completion.has(id)) completion.set(id, str(entry.completion_type))
  }
  const { data, badges, options } = libraryIndex(list, active)
  const text = needle.trim().toLowerCase()
  const filtered = data.filter(({ game, row, code }) => {
    if (!game.title.toLowerCase().includes(text)) return false
    if (status === 'wishlist' && row.is_steam_only) return false
    const platinum = code === 'beaten' && completion.get(game.id) === '100_percent'
    if (status && code !== status && !(status === 'completed' && platinum)) return false
    return keys.every(
      (key) => !selected[key]?.length || values(game, key).some((value) => selected[key]?.includes(value)),
    )
  })
  if (sort === 'name') filtered.sort((a, b) => a.game.title.localeCompare(b.game.title, 'es'))
  if (sort === 'rating') filtered.sort((a, b) => Number(b.row.rating ?? 0) - Number(a.row.rating ?? 0))
  if (sort === 'critic')
    filtered.sort((a, b) => Number(b.game.raw.metacritic_score ?? 0) - Number(a.game.raw.metacritic_score ?? 0))
  if (sort === 'release') filtered.sort((a, b) => b.game.release.localeCompare(a.game.release))
  if (sort === 'played') filtered.sort((a, b) => str(b.row.last_played_at).localeCompare(str(a.row.last_played_at)))
  if (reverse) filtered.reverse()
  const games = filtered.map(({ game }) => game)
  function caption(game: Game) {
    const type = completion.get(game.id)
    if (!type || type === 'none') return null
    return <small>{completionTypes[type] ?? type}</small>
  }
  const results = (
    <>
      <p>
        {games.length} {games.length === 1 ? 'juego' : 'juegos'}
      </p>
      {games.length ? (
        <GameGrid list={games} badges={badges} caption={caption} />
      ) : (
        <p>No hay juegos con estos filtros.</p>
      )}
    </>
  )
  return (
    <div className={s.group}>
      <div className={s.filters}>
        <div className={s.fields}>
          <label>
            <span className="srOnly">Filtrar por título</span>
            <input
              type="search"
              placeholder="Filtrar por título"
              value={needle}
              onChange={(e) => setNeedle(e.target.value)}
            />
          </label>
          <label>
            Estado
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Todos</option>
              {(active ? ['playing', 'to_play'] : statuses).map((k) => (
                <option value={k} key={k}>
                  {statusLabels[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Ordenar
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {Object.entries(orders).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} /> Invertir
            orden
          </label>
        </div>
        <details>
          <summary>
            <IconAdjustmentsHorizontal size={18} aria-hidden /> Más filtros
          </summary>
          <div className={s.fields}>
            {options.map(
              ({ key, items }) =>
                items.length > 0 && (
                  <fieldset key={key}>
                    <legend>{filters[key]}</legend>
                    {items.map((item) => (
                      <label key={item}>
                        <input
                          type="checkbox"
                          checked={selected[key]?.includes(item) ?? false}
                          onChange={(e) =>
                            setSelected({
                              ...selected,
                              [key]: e.target.checked
                                ? [...(selected[key] ?? []), item]
                                : selected[key]?.filter((v) => v !== item),
                            })
                          }
                        />
                        {item}
                      </label>
                    ))}
                  </fieldset>
                ),
            )}
          </div>
          <button type="button" onClick={() => setSelected({})}>
            Limpiar filtros adicionales
          </button>
        </details>
      </div>
      {status === 'completed' ? <Read query={history}>{() => results}</Read> : results}
    </div>
  )
}
export function Library() {
  const { user } = useAccount()
  const [params] = useSearchParams()
  const requested = params.get('vista') ?? ''
  const view = ['biblioteca', 'estanteria', 'colecciones'].includes(requested) ? requested : 'activos'
  const query = useRead(
    'library',
    [user?.id],
    (signal) => library(user!.id, signal),
    Boolean(user) && ['activos', 'biblioteca'].includes(view),
  )
  if (!user) return <PrivateEntry />
  return (
    <div className={s.page}>
      <h1>Mis juegos</h1>
      <SectionNav label="Secciones de Mis juegos" current={view}>
        {views.map(([k, label, Icon]) => (
          <Link key={k} to={'?vista=' + k} aria-current={view === k ? 'page' : undefined}>
            <Icon size={18} aria-hidden />
            {label}
          </Link>
        ))}
      </SectionNav>
      {view === 'estanteria' ? (
        <Shelf owner={user.id} />
      ) : view === 'colecciones' ? (
        <Groups owner={user.id} />
      ) : (
        <Read query={query}>
          {(list) => <LibraryGrid owner={user.id} key={view} list={list} active={view === 'activos'} />}
        </Read>
      )}
    </div>
  )
}
