import { Carousel } from '../../ui/Carousel'
import { CoverMarks } from '../catalog/CoverMarks'
import { Link } from 'react-router'
import {
  IconCheck,
  IconTrophy,
  IconPlayerPlayFilled,
  IconBookmarkFilled,
  IconHeartFilled,
  IconArrowRight,
} from '@tabler/icons-react'
import { Art, useCatalogTab } from '../catalog/CatalogUI'
import { PlatformLogo } from '../catalog/FilterChoices'
import { number, type Row } from '../catalog/model'
import { libraryIndex } from './Library'
import { completionByGame } from './reviewModel'
import p from './profile.module.css'

export function About({
  bio,
  platforms,
  list,
  history,
}: {
  history?: Row[]
  bio: string
  platforms: string[]
  list: Row[]
}) {
  const genres = new Map<string, number>()
  const ratings = Array<number>(10).fill(0)
  const { data } = libraryIndex(list, false)
  for (const { game } of data) {
    for (const genre of game.genres) genres.set(genre, (genres.get(genre) ?? 0) + 1)
  }
  const seen = new Set<number>()
  for (const row of history ?? list) {
    const id = Number(row.game_id)
    if (seen.has(id)) continue
    const rating = number(row.rating)
    if (rating != null) seen.add(id)
    if (rating && rating >= 1 && rating <= 10) ratings[Math.round(rating) - 1]!++
  }
  const top = [...genres].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const peak = Math.max(...ratings)
  if (!bio && !platforms.length && !peak && !top.length) return null
  return (
    <aside className={p.aside}>
      {bio && (
        <section className={p.bio}>
          <h2>Biografía</h2>
          <p>{bio}</p>
        </section>
      )}
      {!!platforms.length && (
        <section>
          <h2>Plataformas</h2>
          <div className={p.tags}>
            {platforms.map((name) => (
              <span key={name}>
                <PlatformLogo name={name} />
                {name}
              </span>
            ))}
          </div>
        </section>
      )}
      {peak > 0 && (
        <section>
          <h2>Puntuaciones</h2>
          <div className={p.graph}>
            {ratings.map((n, i) => (
              <div key={i} title={n + ' con nota ' + (i + 1)}>
                <span>{n || ''}</span>
                <i style={{ height: Math.round((n / peak) * 65) + '%' }} />
                {i + 1}
              </div>
            ))}
          </div>
        </section>
      )}
      {!!top.length && (
        <section>
          <h2>Géneros favoritos</h2>
          {top.map(([name, count]) => (
            <div key={name}>
              {name} <b>{count}</b>
              <progress aria-label={name} value={count} max={top[0]![1]} />
            </div>
          ))}
        </section>
      )}
    </aside>
  )
}
const groups = {
  wishlist: 'Wishlist',
  to_play: 'Por jugar',
  playing: 'Jugando',
  beaten: 'Terminados',
  completed: 'Platinos',
}
export function ProfileRows({ list, entries }: { list: Row[]; entries: Row[] }) {
  const tab = useCatalogTab()
  const { data } = libraryIndex(list, false)
  const completion = completionByGame(entries)
  const rows = Object.entries(groups).map(([key, title]) => ({
    key,
    title,
    to: '?vista=juegos&estado=' + key,
    items: data.filter(({ game, code, row }) =>
      code === key || (key === 'beaten' && code === 'completed')
        ? key !== 'wishlist' || !row.is_steam_only
        : key === 'completed' && code === 'beaten' && completion.get(game.id) === '100_percent',
    ),
  }))
  return (
    <>
      <div className={p.totals}>
        {['beaten', 'completed', 'playing', 'to_play', 'wishlist'].map((key, i) => {
          const { items, to, title } = rows.find((r) => r.key === key)!
          const Icon = [IconCheck, IconTrophy, IconPlayerPlayFilled, IconBookmarkFilled, IconHeartFilled][i]!
          return (
            <Link key={key} to={to}>
              <b>
                <Icon aria-hidden size={21} />
                {String(items.length).padStart(3, '0')}
              </b>
              {title}
            </Link>
          )
        })}
      </div>
      {rows
        .filter((r) => r.items.length)
        .map(({ key, title, to, items }) => (
          <section key={key}>
            <div className={p.heading}>
              <h2>{title}</h2>
              <Link to={to}>
                Ver todo <IconArrowRight size={17} aria-hidden />
              </Link>
            </div>
            <Carousel className={p.strip} label={title}>
              {items.slice(0, 15).map(({ game, row }) => (
                <li key={game.id}>
                  <Link to={tab + '/' + game.id} title={game.title}>
                    <span className={p.frame}>
                      <Art src={game.cover} />
                      <CoverMarks
                        category={game.category}
                        type={completion.get(game.id)}
                        badge={{ status: String(row.status), rating: number(row.rating) }}
                      />
                    </span>
                    <strong data-cover-title={game.cover ? '' : undefined}>{game.title}</strong>
                  </Link>
                </li>
              ))}
            </Carousel>
          </section>
        ))}
    </>
  )
}
