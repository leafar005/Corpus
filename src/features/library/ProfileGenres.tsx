import { useMemo, useRef, useState } from 'react'
import { CoverLink } from '../../ui/CoverLink'
import { IconChevronRight } from '@tabler/icons-react'
import { Dialog } from '../../ui/Dialog'
import { Button } from '../../ui/Primitives'
import { LoadMore } from '../../ui/LoadMore'
import { Art, useCatalogTab } from '../catalog/CatalogUI'
import { translateGenre } from '../catalog/filterOptions'
import { number, str, type Game } from '../catalog/model'
import type { libraryIndex } from './Library'
import { localDay } from './reviewModel'
import p from './profile.module.css'

type Entries = ReturnType<typeof libraryIndex>['data']
type GenreGame = { game: Game; hours: number }

function activityYear(value: unknown) {
  const day = localDay(str(value))
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day.slice(0, 4) : ''
}

function favorites(data: Entries, year: string) {
  const years = new Set<string>()
  const genres = new Map<string, Map<number, GenreGame>>()
  for (const { game, row } of data) {
    if (!game.genres.length) continue
    const played = activityYear(row.last_played_at) || activityYear(row.updated_at)
    if (played) years.add(played)
    if (year && year !== played) continue
    const hours = number(row.play_time_hours) ?? 0
    for (const raw of game.genres) {
      const name = translateGenre(raw)
      if (!name) continue
      const entries = genres.get(name) ?? new Map<number, GenreGame>()
      entries.set(game.id, { game, hours })
      genres.set(name, entries)
    }
  }
  const top = [...genres].sort((a, b) => b[1].size - a[1].size).slice(0, 5)
  return { years: [...years].sort().reverse(), top }
}

export function ProfileGenres({ data }: { data: Entries }) {
  const [year, setYear] = useState('')
  const [selected, setSelected] = useState('')
  const [limit, setLimit] = useState(12)
  const list = useRef<HTMLDivElement>(null)
  const tab = useCatalogTab()
  const { years, top } = useMemo(() => favorites(data, year), [data, year])
  const games = useMemo(() => {
    const items = top.find(([name]) => name === selected)?.[1]
    return items && [...items.values()].sort((a, b) =>
      b.hours - a.hours || a.game.title.localeCompare(b.game.title, 'es'),
    )
  }, [selected, top])
  return (
    <section>
      <h2>Géneros favoritos</h2>
      {(!!years.length || year) && (
        <select aria-label="Año de géneros favoritos" value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">Todos los años</option>
          {years.map((y) => <option key={y}>{y}</option>)}
          {year && !years.includes(year) && <option>{year}</option>}
        </select>
      )}
      {!top.length && <p>Sin juegos en este año.</p>}
      {top.map(([name, items]) => (
        <button key={name} type="button" className={p.genre} aria-haspopup="dialog"
          aria-label={name + ' · ' + items.size + (items.size === 1 ? ' juego' : ' juegos')}
          onClick={() => { setSelected(name); setLimit(12) }}>
          <span>{name}</span>
          <strong>{items.size}</strong>
          <IconChevronRight size={16} aria-hidden />
          <progress aria-hidden value={items.size} max={top[0]![1].size} />
        </button>
      ))}
      {games && (
        <Dialog title={selected + (year ? ' · ' + year : '')} onCancel={() => setSelected('')}>
          <div ref={list} className={p.genreGames}>
            {games.slice(0, limit).map(({ game, hours }) => (
              <CoverLink cover={game.cover} key={game.id} to={tab + '/' + game.id} title={game.title} aria-label={game.title}>
                <Art src={game.cover} />
                <span data-cover-title={game.cover ? '' : undefined}>{game.title}</span>
                {hours > 0 && <small>{hours.toLocaleString('es-ES')} h</small>}
              </CoverLink>
            ))}
            <LoadMore
              hasMore={games.length > limit}
              count={limit}
              root={list}
              onLoadMore={() => setLimit((prev) => prev + 12)}
            />
          </div>
          <div className={p.genreActions}>
            <Button onClick={() => setSelected('')}>Cerrar</Button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
