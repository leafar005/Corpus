import { Carousel } from '../../ui/Carousel'
import { CoverMarks } from '../catalog/CoverMarks'
import { Link } from 'react-router'
import { CoverLink } from '../../ui/CoverLink'
import {
  IconCheck,
  IconTrophy,
  IconPlayerPlayFilled,
  IconBookmarkFilled,
  IconHeartFilled,
  IconArrowRight,
} from '@tabler/icons-react'
import { Art, useCatalogTab } from '../catalog/CatalogUI'
import { PlatformMosaicIcon, platformMosaicMeta } from '../catalog/FilterChoices'
import { number, type Row } from '../catalog/model'
import { libraryIndex } from './Library'
import { ProfileGenres } from './ProfileGenres'
import { EarnedAwards } from './Achievements'
import { matchesStatus } from './reviewModel'
import { histogram } from './profileModel'
import p from './profile.module.css'

export function About({
  owner,
  awardsPath,
  bio,
  platforms,
  list,
}: {
  owner: string
  awardsPath: string
  bio: string
  platforms: string[]
  list: Row[]
}) {
  const ratings = histogram(list, [])
  const { data } = libraryIndex(list, false)
  const hasGenres = data.some(({ game }) => game.genres.length > 0)
  const peak = Math.max(...ratings)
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
          <ul className={p.platformMosaic}>
            {platforms.map((name) => {
              const meta = platformMosaicMeta(name)
              return (
                <li
                  key={name}
                  className={p.platformTile}
                  data-neutral={meta.neutral || undefined}
                  style={meta.style}
                  title={meta.label}
                >
                  <span className={p.platformGlyph}>
                    <PlatformMosaicIcon name={name} size={24} />
                  </span>
                  <span className="srOnly">{meta.label}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <section className={p.badges} aria-label="Logros">
        <h2>Logros</h2>
        <EarnedAwards owner={owner} base={awardsPath} />
        <Link className={p.allAwards} to={awardsPath}>
          Ver todos <IconArrowRight size={16} aria-hidden />
        </Link>
      </section>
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
      {hasGenres && <ProfileGenres data={data} />}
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
export function ProfileRows({ list }: { list: Row[] }) {
  const tab = useCatalogTab()
  const { data, completion } = libraryIndex(list, false)
  const rows = Object.entries(groups).map(([key, title]) => ({
    key,
    title,
    to: '?vista=juegos&estado=' + key,
    items: data.filter(({ code, row }) =>
      matchesStatus(code, key) && (key !== 'wishlist' || !row.is_steam_only),
    ),
  }))
  return (
    <>
      <div className={p.totals}>
        {['beaten', 'completed', 'playing', 'to_play', 'wishlist'].map((key, i) => {
          const { items, to, title } = rows.find((r) => r.key === key)!
          const Icon = [IconCheck, IconTrophy, IconPlayerPlayFilled, IconBookmarkFilled, IconHeartFilled][i]!
          return (
            <Link key={key} to={to} data-state={key}>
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
                  <CoverLink cover={game.cover} to={tab + '/' + game.id} title={game.title}>
                    <span className={p.frame}>
                      <Art src={game.cover} />
                      <CoverMarks
                        category={game.category}
                        type={completion.get(game.id)}
                        badge={{ status: String(row.status), rating: number(row.rating) }}
                      />
                    </span>
                    <strong data-cover-title={game.cover ? '' : undefined}>{game.title}</strong>
                  </CoverLink>
                </li>
              ))}
            </Carousel>
          </section>
        ))}
    </>
  )
}
