import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { reviewReferences } from '../library/data'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CatalogError, catalogKey } from './api'
import { Dialog } from '../../ui/Dialog'
import { Button } from '../../ui/Primitives'
import { Carousel } from '../../ui/Carousel'
import { Bone } from '../../ui/Skeleton'
import { Link } from 'react-router'
import { CoverLink } from '../../ui/CoverLink'
import { IconCalendarEvent, IconClockHour4, IconHeart, IconMessage2, IconStarFilled, IconTicket } from '@tabler/icons-react'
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
import { Showcase } from './Showcase'
import { anticipated, globalReviews, playing, playingScenes } from './homeRepository'
import { gameId, httpUrl, object, str } from './model'
import s from './home.module.css'

function useReferences() {
  const client = useQueryClient()
  return (owner: string) => client.fetchQuery({
    queryKey: catalogKey('completions', owner),
    queryFn: ({ signal }) => reviewReferences(owner, signal),
    staleTime: 30000,
  })
}

function Hero({ owner }: { owner: string }) {
  const references = useReferences()
  const query = useRead('playing', [owner], (signal) => playing(owner, signal, references(owner)))
  const ids = query.data?.list.map((g) => g.id).filter((id) => id > 0) ?? []
  const scenes = useQuery({
    queryKey: catalogKey('playing-scenes', ids),
    queryFn: ({ signal }) => playingScenes(ids, signal),
    enabled: ids.length > 0,
    retry: (count, error) =>
      count === 0 && error instanceof CatalogError && (error.status === 0 || error.status >= 500),
  })
  if (query.isPending)
    return (
      <section className={s.hero} data-hero data-skeleton="hero" role="status" aria-busy="true">
        <span className="srOnly">Cargando tus juegos…</span>
        <div className={s.progress} aria-hidden />
        <div className={s.inner} aria-hidden>
          <div className={s.lead}>
            <div className={s.welcome}>
              <Bone width="70%" height="1.15em" />
            </div>
            <div className={s.now}>
              <Bone width="9.5rem" height="1.5em" />
            </div>
            <div className={s.name}>
              <Bone width="92%" height="1.12em" />
            </div>
            <div className={s.actions}>
              <Bone width="10rem" height="46px" />
              <Bone width="7rem" height="46px" />
            </div>
          </div>
          <div className={s.poster} data-poster>
            <Bone />
          </div>
        </div>
      </section>
    )
  return <Read query={query}>{(library) => <Showcase library={library} scenes={scenes.data} />}</Read>
}

const icons = {
  bundles_ending_soon: IconTicket,
  stash_activity: IconMessage2,
  wishlist_anticipated: IconHeart,
  anticipated_games: IconCalendarEvent,
}

function Releases({
  owner,
  full,
  heading,
}: {
  owner?: string
  full: boolean
  heading: ReactNode
}) {
  const references = useReferences()
  const query = useRead('anticipated', [owner], (signal) =>
    anticipated(signal, owner, owner ? references(owner) : undefined))
  const now = useClock()
  if (query.data && !query.data.length) return null
  return (
    <section className={s.section}>
      {heading}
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
        {(list) => (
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
        )}
      </Read>
    </section>
  )
}

function StashNote({
  row,
  selected,
  onOpen,
  onClose,
}: {
  row: Record<string, unknown>
  selected: boolean
  onOpen: () => void
  onClose: () => void
}) {
  const game = object(row.games)
  const id = gameId(row.game_id)
  const cover = httpUrl(game.cover_url)
  const avatar = httpUrl(row.stash_user_avatar_url)
  const comment = str(row.comment)
  const textRef = useRef<HTMLParagraphElement>(null)
  const [truncated, setTruncated] = useState(false)
  useLayoutEffect(() => {
    const el = textRef.current
    if (!el || !comment) {
      setTruncated(false)
      return
    }
    const measure = () => setTruncated(el.scrollHeight > el.clientHeight + 1)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [comment])
  return (
    <li>
      {id && cover && (
        <CoverLink cover={cover} to={'/inicio/' + id} aria-label={'Abrir ficha de ' + str(game.title)}>
          <Art src={cover} />
        </CoverLink>
      )}
      <div>
        <div className={s.author}>
          <span className={s.authorName}>
            {avatar && (
              <img
                className={s.authorAvatar}
                src={avatar}
                alt=""
                width="24"
                height="24"
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.hidden = true
                }}
              />
            )}
            <strong>{str(row.stash_user_display_name)}</strong>
          </span>
          {row.rating != null && (
            <strong className={s.ratingBadge}>
              <IconStarFilled size={16} aria-hidden />
              {Number(row.rating).toLocaleString('es-ES', { maximumFractionDigits: 2 })}
            </strong>
          )}
        </div>
        {id && <Link to={'/inicio/' + id}>{str(game.title) || 'Ver juego'}</Link>}
        {comment && <p ref={textRef}>{comment}</p>}
        {comment && truncated && (
          <button className={s.readMore} type="button" onClick={onOpen}>
            Leer reseña completa
          </button>
        )}
        {selected && (
          <Dialog title={str(game.title) || 'Reseña de Stash'} onCancel={onClose}>
            <div className={s.author}>
              <span className={s.authorName}>
                {avatar && (
                  <img
                    className={s.authorAvatar}
                    src={avatar}
                    alt=""
                    width="24"
                    height="24"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.hidden = true
                    }}
                  />
                )}
                <strong>{str(row.stash_user_display_name) || 'Usuario de Stash'}</strong>
              </span>
              {row.rating != null && (
                <strong className={s.ratingBadge}>
                  <IconStarFilled size={16} aria-hidden />
                  {Number(row.rating).toLocaleString('es-ES', { maximumFractionDigits: 2 })}
                </strong>
              )}
            </div>
            <time className={s.reviewDate}>{printedDate(str(row.stash_created_at))}</time>
            <div className={s.fullNote}>{comment}</div>
            <div className={s.noteActions}>
              {id && (
                <Link className={s.noteLink} to={'/inicio/' + id}>
                  Ver ficha
                </Link>
              )}
              <Button variant="outline" onClick={onClose}>Cerrar</Button>
            </div>
          </Dialog>
        )}
      </div>
    </li>
  )
}

function Activity({ heading }: { heading: ReactNode }) {
  const query = useRead('global-reviews', [], globalReviews)
  const [selected, setSelected] = useState<string>()
  if (query.data && !query.data.length) return null
  return (
    <section className={s.section}>
      {heading}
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
        {(list) => (
          <Carousel label="Actividad de Stash" className={s.notes}>
            {list.map((row) => (
              <StashNote
                key={String(row.id)}
                row={row}
                selected={selected === String(row.id)}
                onOpen={() => setSelected(String(row.id))}
                onClose={() => setSelected(undefined)}
              />
            ))}
          </Carousel>
        )}
      </Read>
    </section>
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
        if (key === 'hero') return <Hero key={key} owner={user.id} />
        if (!preferences.record && !preferences.issue) return null
        const Icon = icons[key as keyof typeof icons]
        const heading = (
          <h2>
            <Icon size={23} stroke={1.9} aria-hidden />
            {sectionLabels[key]}
          </h2>
        )
        if (key === 'bundles_ending_soon')
          return <Bundles key={key} days={settings.home_bundles_ending_soon_days} heading={heading} />
        if (key === 'stash_activity') return <Activity key={key} heading={heading} />
        return (
          <Releases
            key={key}
            heading={heading}
            owner={key === 'wishlist_anticipated' ? user.id : undefined}
            full={
              (key === 'wishlist_anticipated'
                ? settings.wishlist_countdown_style
                : settings.anticipated_countdown_style) === 'full'
            }
          />
        )
      })}
    </div>
  )
}
