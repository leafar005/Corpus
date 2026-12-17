import { Bone, Skeleton } from '../../ui/Skeleton'
import { Choices } from '../catalog/FilterChoices'
import { IconSearch } from '@tabler/icons-react'
import catalog from '../catalog/catalog.module.css'
import { Button } from '../../ui/Primitives'
import {
  IconAdjustmentsHorizontal,
  IconBooks,
  IconDeviceGamepad2,
  IconLibrary,
  IconLayoutGrid,
} from '@tabler/icons-react'
import { useCallback, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { SectionNav } from '../../ui/SectionNav'
import { useAccount } from '../account/AccountLayout'
import { PrivateEntry } from '../account/AccountPages'
import { Read, useRead } from '../catalog/CatalogUI'
import { GameGrid } from '../catalog/GameGrid'
import { filterOptions } from '../catalog/filterOptions'
import { parseGame, statusLabels, str, number } from '../catalog/model'
import type { Row, Game } from '../catalog/model'
import { library, completions } from './data'
import { Shelf } from './Shelf'
import { Groups } from './Groups'
import { statuses, statusOf, completionTypes, completionByGame } from './reviewModel'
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
    return game && (!active || code === 'playing' || code === 'to_play' || code === 'wishlist')
      ? [{ game, row, code, title: game.title.toLowerCase() }]
      : []
  })
  const badges = new Map(
    data.map(({ game, row, code }) => [
      game.id,
      { status: code || str(row.status), rating: number(row.rating) },
    ]),
  )
  const needsHistory = data.some(({code}) => code === 'playing' || code === 'beaten')
  // The profile also uses this index, without opening the filter panel.
  let options: { key: keyof typeof filters; items: string[] }[] | undefined
  const facets = () => options ??= keys.map((key) => ({
    key,
    items: [...new Set(data.flatMap(({ game }) => values(game, key)))].sort((a, b) => a.localeCompare(b, 'es')),
  }))
  return { data, badges, needsHistory, facets }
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
  owner,
  active = false,
  initialStatus = '',
}: {
  list: Row[]
  owner: string
  active?: boolean
  initialStatus?: string
}) {
  const [needle, setNeedle] = useState('')
  const [status, setStatus] = useState(initialStatus)
  const [sort, setSort] = useState('recent')
  const [reverse, setReverse] = useState(false)
  const [opened, setOpened] = useState(false)
  const [selected, setSelected] = useState<Partial<Record<keyof typeof filters, string[]>>>({})
  const { data, badges: initialBadges, needsHistory, facets } = libraryIndex(list, active)
  const history = useRead(
    'completions',
    [owner],
    (signal) => completions(owner, signal),
    needsHistory,
  )
  const completion = useMemo(() => completionByGame(history.data ?? []), [history.data])
  const badges = useMemo(() => {
    let updated: typeof initialBadges | undefined
    for (const [id, type] of completion) {
      const badge = initialBadges.get(id)
      if (badge?.status === 'beaten' && type === '100_percent') {
        updated ??= new Map(initialBadges)
        updated.set(id, { ...badge, status: 'completed' })
      }
    }
    return updated ?? initialBadges
  }, [completion, initialBadges])
  const text = needle.trim().toLowerCase()
  const applied = keys.filter((key) => selected[key]?.length)
  const filtered = data.filter(({ game, row, code, title }) => {
    if (text && !title.includes(text)) return false
    if ((status === 'wishlist' || (active && code === 'wishlist')) && row.is_steam_only) return false
    const platinum = code === 'beaten' && completion.get(game.id) === '100_percent'
    if (
      status &&
      code !== status &&
      !(status === 'completed' && platinum) &&
      !(status === 'beaten' && code === 'completed')
    )
      return false
    return applied.every(
      (key) => values(game, key).some((value) => selected[key]?.includes(value)),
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
    filtered.sort((a, b) => str(b.row.last_played_at).localeCompare(str(a.row.last_played_at)))
  if (reverse) filtered.reverse()
  const games = filtered.map(({ game }) => game)
  const caption = useCallback((game: Game) => {
    const type = completion.get(game.id)
    if (!type || type === 'none' || type === '100_percent') return null
    return <small>{completionTypes[type] ?? type}</small>
  }, [completion])
  const results = (
    <>
      <p>
        {games.length} {games.length === 1 ? 'juego' : 'juegos'}
      </p>
      {active ? (
        (['playing', 'to_play', 'wishlist'] as const)
          .filter((key) => !status || key === status)
          .map((key) => {
            const group = filtered.filter((entry) => entry.code === key).map((entry) => entry.game)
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
          <IconSearch size={20} aria-hidden />
          <input
            type="search"
            aria-label="Filtrar por título"
            placeholder="Filtrar por título"
            value={needle}
            onChange={(e) => setNeedle(e.target.value)}
          />
          <select aria-label="Estado" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todos</option>
            {(active ? ['playing', 'to_play', 'wishlist'] : statuses).map((k) => (
              <option key={k} value={k}>
                {statusLabels[k]}
              </option>
            ))}
          </select>
        </div>
        <details className={catalog.filters} onToggle={(event) => { if (event.currentTarget.open) setOpened(true) }}>
          <summary aria-label="Filtros y orden" title="Filtros y orden">
            <IconAdjustmentsHorizontal size={20} aria-hidden />
            <span>Filtros y orden</span>
            {Object.values(selected).flat().length > 0 && ' · ' + Object.values(selected).flat().length}
          </summary>
          {opened && <>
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
              setStatus('')
              setSort('recent')
              setReverse(false)
            }}
          >
            Limpiar filtros
          </Button>
          </>}
        </details>
      </div>
      {status === 'completed' && needsHistory ? (
        <Read query={history} shape="grid">
          {() => results}
        </Read>
      ) : (
        results
      )}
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
        <Read
          query={query}
          pending={
            <div className={s.group}>
              <div className={catalog.form} aria-hidden>
                <div className={catalog.search}>
                  <Bone height="45px" />
                  <Bone height="45px" />
                </div>
                <div className={catalog.filters}>
                  <Bone height="46px" />
                </div>
              </div>
              <Bone width="5.1rem" height="1.5rem" />
              {view === 'activos' && <Bone width="7rem" height="1.4rem" />}
              <Skeleton shape="grid" label="Cargando biblioteca…" />
            </div>
          }
        >
          {(list) => <LibraryGrid owner={user.id} key={view} list={list} active={view === 'activos'} />}
        </Read>
      )}
    </div>
  )
}
