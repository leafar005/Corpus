import { Bone, Skeleton } from '../../ui/Skeleton'
import { Choices } from '../catalog/FilterChoices'
import { FilterPanel } from '../catalog/FilterPanel'
import { IconSearch, IconX } from '@tabler/icons-react'
import catalog from '../catalog/catalog.module.css'
import { Button } from '../../ui/Primitives'
import {
  IconBooks,
  IconDeviceGamepad2,
  IconLibrary,
  IconLayoutGrid,
} from '@tabler/icons-react'
import { OfflineLibrary, useOffline } from './OfflineLibrary'
import { saveSnapshot } from '../../data/offlineLibrary'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { SectionLink, SectionNav, SectionPanel } from '../../ui/SectionNav'
import { useAccount } from '../account/AccountLayout'
import { Read, useRead } from '../catalog/CatalogUI'
import { GameGrid } from '../catalog/GameGrid'
import { filterOptions, translateGenre, translateMode, translatePerspective, translateTheme } from '../catalog/filterOptions'
import { parseGame, statusLabels, str, number } from '../catalog/model'
import type { Row, Game } from '../catalog/model'
import { library } from './data'
import { Shelf } from './Shelf'
import { Groups } from './Groups'
import { statuses, displayStatus, completionTypes, matchesStatus } from './reviewModel'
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
  played: 'Fecha',
  name: 'Título',
  rating: 'Mi nota',
  release: 'Lanzamiento',
  critic: 'Metacritic',
}

function values(game: Game, row: Row, key: keyof typeof filters) {
  if (key === 'platforms' && str(row.platform)) return [str(row.platform)]
  if (key === 'category') return [filterOptions.game_type.find(([code]) => code === game.category)?.[1] ?? 'Otros']
  if (key === 'genres') return game.genres.map(translateGenre)
  if (key === 'themes') return game.themes.map(translateTheme)
  if (key === 'modes') return game.modes.map(translateMode)
  if (key === 'perspectives') return game.perspectives.map(translatePerspective)
  return game[key]
}
function buildIndex(list: Row[], active: boolean) {
  const data = list.flatMap((row) => {
    const game = parseGame(row.games)
    const code = displayStatus(row.status, row.completion_type)
    return game && (!active || code === 'playing' || code === 'on_hold' || code === 'to_play' || code === 'wishlist')
      ? [{ game, row, code, title: game.title.toLowerCase() }]
      : []
  })
  const badges = new Map(
    data.map(({ game, row, code }) => [
      game.id,
      { status: code || str(row.status), rating: number(row.rating) },
    ]),
  )
  const completion = new Map(data.map(({ game, row }) => [game.id, str(row.completion_type)]))
  // The profile also uses this index, without opening the filter panel.
  let options: { key: keyof typeof filters; items: string[] }[] | undefined
  const facets = () => options ??= keys.map((key) => ({
    key,
    items: [...new Set(data.flatMap(({ game, row }) => values(game, row, key)))].sort((a, b) => a.localeCompare(b, 'es')),
  }))
  return { data, badges, completion, facets }
}

// TanStack Query replaces the immutable row array on edits and account changes.
// Keep parsed games and filter options only while the matching array remains cached.
const allGames = new WeakMap<Row[], ReturnType<typeof buildIndex>>()
const activeGames = new WeakMap<Row[], ReturnType<typeof buildIndex>>()
export function libraryIndex(list: Row[], active: boolean) {
  const cache = active ? activeGames : allGames
  const existing = cache.get(list)
  if (existing) return existing
  const index = buildIndex(list, active)
  cache.set(list, index)
  return index
}
export function LibraryGrid({
  list,
  active = false,
  initialStatus = '',
}: {
  list: Row[]
  active?: boolean
  initialStatus?: string
}) {
  const defaultStatus = active ? initialStatus : initialStatus || 'beaten'
  const defaultSort = active ? 'recent' : 'played'
  const [needle, setNeedle] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState(defaultStatus)
  const [sort, setSort] = useState(defaultSort)
  const [reverse, setReverse] = useState(false)
  const [selected, setSelected] = useState<Partial<Record<keyof typeof filters, string[]>>>({})
  const { data, badges, completion, facets } = libraryIndex(list, active)
  const text = needle.trim().toLowerCase()
  const applied = keys.filter((key) => selected[key]?.length)
  const filtered = data.filter(({ game, row, code, title }) => {
    if (text && !title.includes(text)) return false
    if ((status === 'wishlist' || (active && code === 'wishlist')) && row.is_steam_only) return false
    if (!matchesStatus(code, status)) return false
    return applied.every(
      (key) => values(game, row, key).some((value) => selected[key]?.includes(value)),
    )
  })
  if (sort === 'name') filtered.sort((a, b) => a.game.title.localeCompare(b.game.title, 'es'))
  if (sort === 'rating') filtered.sort((a, b) => Number(b.row.rating ?? 0) - Number(a.row.rating ?? 0))
  if (sort === 'critic')
    filtered.sort(
      (a, b) => Number(b.game.raw.metacritic_score ?? 0) - Number(a.game.raw.metacritic_score ?? 0),
    )
  if (sort === 'release') filtered.sort((a, b) => b.game.release.localeCompare(a.game.release))
  if (sort === 'played')
    filtered.sort((a, b) =>
      (str(b.row.last_played_at) || str(b.row.updated_at)).localeCompare(
        str(a.row.last_played_at) || str(a.row.updated_at),
      ),
    )
  if (reverse) filtered.reverse()
  const games = filtered.map(({ game }) => game)
  const caption = useCallback((game: Game) => {
    const type = completion.get(game.id)
    if (!type || type === 'none' || type === '100_percent') return null
    return <small>{completionTypes[type] ?? type}</small>
  }, [completion])
  const results = (
    <>
      {active ? (
        (['playing', 'to_play', 'wishlist'] as const)
          .filter((key) => !status || key === status)
          .map((key) => {
            const group = filtered.filter((entry) => matchesStatus(entry.code, key)).map((entry) => entry.game)
            return (
              <section key={key} className={s.group}>
                <h2>
                  {key === 'playing' ? 'En curso' : statusLabels[key]} <small>{group.length}</small>
                </h2>
                {group.length ? (
                  <GameGrid list={group} badges={badges} types={completion} caption={caption} />
                ) : (
                  <p>Aún no hay juegos en esta sección.</p>
                )}
              </section>
            )
          })
      ) : games.length ? (
        <GameGrid list={games} badges={badges} types={completion} caption={caption} />
      ) : (
        <p>No hay juegos con estos filtros.</p>
      )}
    </>
  )
  return (
    <div className={s.group}>
      <div className={catalog.form}>
        <div className={catalog.search}>
          <div className={catalog.searchField}>
            <IconSearch size={20} aria-hidden />
            <input
              ref={searchInput}
              type="search"
              aria-label="Filtrar por título"
              placeholder="Título…"
              value={needle}
              onChange={(e) => setNeedle(e.target.value)}
            />
            {needle.length > 0 && (
              <button
                type="button"
                className={catalog.searchClear}
                aria-label="Borrar texto"
                title="Borrar texto"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setNeedle('')
                  searchInput.current?.focus({ preventScroll: true })
                }}
              >
                <IconX size={16} stroke={2.2} aria-hidden />
              </button>
            )}
          </div>
          <select aria-label="Estado" value={status} onChange={(e) => setStatus(e.target.value)}>
            {active && <option value="">Todos</option>}
            {(active ? ['playing', 'to_play', 'wishlist'] : statuses).map((k) => (
              <option key={k} value={k}>
                {statusLabels[k]}
              </option>
            ))}
          </select>
        </div>
        <FilterPanel count={Object.values(selected).flat().length}>
          {() => <>
          <div className={catalog.facets}>
            <div className={catalog.row}>
              <label>
                Ordenar por{' '}
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                  {Object.entries(orders).map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} />{' '}
                Invertir orden
              </label>
            </div>
            {facets().map(
              ({ key, items }) =>
                !!items.length && (
                  <Choices
                    key={key}
                    platforms={key === 'platforms'}
                    title={filters[key]}
                    count={selected[key]?.length ?? 0}
                    clear={() => setSelected({ ...selected, [key]: [] })}
                    items={items}
                    input={(item) => (
                      <input
                        type="checkbox"
                        checked={selected[key]?.includes(item) ?? false}
                        onChange={(e) =>
                          setSelected({
                            ...selected,
                            [key]: e.target.checked
                              ? [...(selected[key] ?? []), item]
                              : selected[key]?.filter((id) => id !== item),
                          })
                        }
                      />
                    )}
                  />
                ),
            )}
          </div>
          <Button
            variant="outline"
            onClick={() => {
              setSelected({})
              setStatus(defaultStatus)
              setSort(defaultSort)
              setReverse(false)
            }}
          >
            Limpiar filtros
          </Button>
          </>}
        </FilterPanel>
      </div>
      {results}
    </div>
  )
}
export function Library() {
  const { user } = useAccount()
  const [params] = useSearchParams()
  const offline = useOffline()
  const [failed, setFailed] = useState(false)
  const requested = params.get('vista') ?? ''
  const view = ['biblioteca', 'estanteria', 'colecciones'].includes(requested) ? requested : 'activos'
  const query = useRead(
    'library',
    [user.id],
    (signal) => library(user.id, signal),
    !offline && ['activos', 'biblioteca'].includes(view),
  )
  const { data, dataUpdatedAt } = query
  useEffect(() => {
    if (!data || !dataUpdatedAt) return
    void saveSnapshot(user.id, data, dataUpdatedAt).then(() => setFailed(false), () => setFailed(true))
  }, [data, dataUpdatedAt, user.id])
  return (
    <div className={s.page}>
      <h1>Mis juegos</h1>
      {failed && <p role="status">No se pudo actualizar la copia sin conexión. Comprueba el espacio disponible.</p>}
      <SectionNav label="Secciones de Mis juegos" current={view}>
        {views.map(([k, label, Icon]) => (
          <SectionLink key={k} to={'?vista=' + k} aria-current={view === k ? 'page' : undefined}>
            <Icon size={18} aria-hidden />
            {label}
          </SectionLink>
        ))}
      </SectionNav>
      <SectionPanel current={view} order={views.map(([key]) => key)}>
        {offline ? (
          view === 'activos' || view === 'biblioteca'
            ? <OfflineLibrary owner={user.id} active={view === 'activos'} />
            : <p>Abre Mi biblioteca para consultar tus juegos sin conexión.</p>
        ) : view === 'estanteria' ? (
          <Shelf owner={user.id} />
        ) : view === 'colecciones' ? (
          <Groups owner={user.id} />
        ) : (
          <Read
            query={query}
            pending={
              <div className={s.group}>
                <div className={catalog.form} aria-hidden>
                  <div className={catalog.search}>
                    <Bone height="44px" />
                    <Bone height="44px" />
                  </div>
                  <div className={catalog.filters}>
                    <Bone height="34px" />
                  </div>
                </div>
                {view === 'activos' && <Bone width="7rem" height="1.4rem" />}
                <Skeleton shape="grid" label="Cargando biblioteca…" />
              </div>
            }
          >
            {(list) => <LibraryGrid key={view} list={list} active={view === 'activos'} />}
          </Read>
        )}
      </SectionPanel>
    </div>
  )
}
