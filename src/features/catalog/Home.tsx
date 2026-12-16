import { Bone } from '../../ui/Skeleton'
import { Link } from 'react-router'
import { IconCalendarEvent, IconClockHour4, IconHeart, IconMessage2, IconTicket } from '@tabler/icons-react'
import { defaults, normalizedOrder, sectionLabels } from '../../data/settingsModel'
import { useAccount } from '../account/AccountLayout'
import {
  Art,
  Bundles,
  printedDate,
  Read,
  remaining,
  useCatalogSettings,
  useClock,
  useRead,
} from './CatalogUI'
import { Hero } from './Showcase'
import { anticipated, globalReviews } from './homeRepository'
import { gameId, httpUrl, object, str } from './model'
import s from './home.module.css'

const icons = {
  bundles_ending_soon: IconTicket,
  stash_activity: IconMessage2,
  wishlist_anticipated: IconHeart,
  anticipated_games: IconCalendarEvent,
}

function Releases({ owner, full }: { owner?: string; full: boolean }) {
  const query = useRead('anticipated', [owner], (signal) => anticipated(signal, owner))
  const now = useClock()
  return (
    <Read
      query={query}
      pending={
        <div
          className={s.releases}
          role="status"
          data-skeleton="releases"
          aria-busy="true"
          aria-label="Cargando lanzamientos"
        >
          {[1, 2].map((n) => (
            <div key={n}>
              <Bone width="64%" height="1.5rem" />
              <Bone width="43%" height=".95rem" />
              <Bone width="53%" height=".95rem" />
            </div>
          ))}
        </div>
      }
    >
      {(list) =>
        list.length ? (
          <div className={s.releases}>
            {list.map((g) => (
              <Link key={g.id} to={'/inicio/' + g.id}>
                {(g.art[0] || g.cover) && (
                  <img
                    loading="lazy"
                    src={g.art[0] || g.cover}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.hidden = true
                    }}
                  />
                )}
                <strong>{g.title}</strong>
                <time dateTime={g.releaseAt}>{printedDate(g.releaseAt)}</time>
                {g.releaseAt && (
                  <span>
                    <IconClockHour4 size={17} aria-hidden />
                    {remaining(g.releaseAt, full, now)}
                  </span>
                )}
              </Link>
            ))}
          </div>
        ) : (
          <p>No hay lanzamientos próximos.</p>
        )
      }
    </Read>
  )
}

function fadeEdges(el: HTMLUListElement) {
  function update() {
    el.toggleAttribute('data-start', el.scrollLeft > 2)
    el.toggleAttribute('data-end', el.scrollLeft + el.clientWidth < el.scrollWidth - 2)
  }
  const observer = new ResizeObserver(update)
  observer.observe(el)
  el.addEventListener('scroll', update)
  return () => {
    observer.disconnect()
    el.removeEventListener('scroll', update)
  }
}

function Activity() {
  const query = useRead('global-reviews', [], globalReviews)
  return (
    <Read
      query={query}
      pending={
        <div role="status" aria-label="Cargando actividad" aria-busy="true" data-skeleton="notes">
          <ul className={s.notes} aria-hidden>
            {[1, 2, 3, 4].map((n) => (
              <li key={n}>
                <Bone width="4rem" height="5.33rem" />
                <div>
                  <Bone width="45%" height="1rem" />
                  <Bone width="74%" height="1rem" />
                  <Bone height="1rem" />
                  <Bone width="60%" height="1rem" />
                </div>
              </li>
            ))}
          </ul>
        </div>
      }
    >
      {(list) =>
        list.length ? (
          <ul ref={(el) => (el ? fadeEdges(el) : undefined)} className={s.notes}>
            {list.map((row) => {
              const game = object(row.games)
              const id = gameId(row.game_id)
              return (
                <li key={String(row.id)}>
                  {id && httpUrl(game.cover_url) && (
                    <Link to={'/inicio/' + id} aria-label={'Abrir ficha de ' + str(game.title)}>
                      <Art src={httpUrl(game.cover_url)} />
                    </Link>
                  )}
                  <div>
                    <div className={s.author}>
                      <strong>{str(row.stash_user_display_name)}</strong>
                      {row.rating != null && <span>{String(row.rating)}/10</span>}
                    </div>
                    {id && <Link to={'/inicio/' + id}>{str(game.title) || 'Ver juego'}</Link>}
                    <p>{str(row.comment)}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <p>No hay reseñas recientes.</p>
        )
      }
    </Read>
  )
}

export function Home() {
  const { user, preferences } = useAccount()
  const settings = useCatalogSettings()
  const order = normalizedOrder(settings.home_sections_order, defaults.home_sections_order).filter(
    (key) => !settings.home_sections_hidden.includes(key),
  )

  return (
    <div data-home className={s.home}>
      <h1 className="srOnly">Inicio</h1>
      {order.map((key) => {
        if (key === 'hero') return <Hero key={key} owner={user?.id} />
        if (!preferences.record && !preferences.issue) return null
        if (!user && ['stash_activity', 'wishlist_anticipated'].includes(key)) return null
        const Icon = icons[key as keyof typeof icons]
        return (
          <section className={s.section} key={key}>
            <h2>
              <Icon size={23} stroke={1.9} aria-hidden />
              {sectionLabels[key]}
            </h2>
            {key === 'bundles_ending_soon' ? (
              <Bundles days={settings.home_bundles_ending_soon_days} />
            ) : key === 'stash_activity' ? (
              <Activity />
            ) : (
              <Releases
                owner={key === 'wishlist_anticipated' ? user?.id : undefined}
                full={
                  (key === 'wishlist_anticipated'
                    ? settings.wishlist_countdown_style
                    : settings.anticipated_countdown_style) === 'full'
                }
              />
            )}
          </section>
        )
      })}
    </div>
  )
}
