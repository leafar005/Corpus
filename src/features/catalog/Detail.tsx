import { MediaImage } from '../../ui/MediaImage'
import { GameTabs, PageBar } from '../../ui/BackButton'
import { reduceMotion } from '../../ui/motion'
import { ProfileSkeleton } from '../library/ProfileSkeleton'
import { Bone, Skeleton } from '../../ui/Skeleton'
import { lazy, Suspense, useEffect, useState, type CSSProperties } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAccount } from '../account/AccountLayout'
import { Button } from '../../ui/Primitives'
import { ReviewToolbar } from '../library/ReviewToolbar'
import { Gallery } from '../../ui/Gallery'
import { SectionLink, SectionNav, SectionPanel } from '../../ui/SectionNav'
import { Art, printedDate, Read, useCatalogSettings, useCatalogTab, useRead } from './CatalogUI'
import { GameGrid } from './GameGrid'
import { catalogKey, catalogRow, igdb } from './api'
import {
  backfill,
  friendReview,
  friendsWithGame,
  ownReviews,
  related,
  stashReviews,
} from './detailRepository'
import { DetailInfo, GroupLink } from './DetailInfo'
import { filterOptions } from './filterOptions'
import { bundleGame, gameId, httpUrl, igdbImageSize, localizedUrl, object, parseGame, str } from './model'
import { loadBundle } from './homeRepository'
import { ReviewSummary, ReviewState } from '../library/ReviewSummary'
import { localDay, reviewStatus, statusOf } from '../library/reviewModel'
import { uuid } from '../library/profileModel'
const ReviewEditor = lazy(async () => ({ default: (await import('../library/ReviewEditor')).ReviewEditor }))
const PublicProfile = lazy(async () => ({ default: (await import('../library/Profile')).Profile }))
import type { Artwork, Game, Row } from './model'
import { detailFields } from './queries'
import s from './catalog.module.css'
import d from './detail.module.css'
import {
  IconArrowUpRight,
  IconBook,
  IconBrandAndroid,
  IconBrandApple,
  IconBrandDiscord,
  IconBrandFacebook,
  IconBrandInstagram,
  IconBrandReddit,
  IconBrandSteam,
  IconBrandTwitch,
  IconBrandTwitter,
  IconBrandYoutube,
  IconCalendarEvent,
  IconDeviceGamepad2,
  IconDeviceMobile,
  IconDeviceTablet,
  IconExternalLink,
  IconLink,
  IconPlayerPlayFilled,
  IconShoppingBag,
  IconStarFilled,
  IconUsers,
  IconWorld,
} from '@tabler/icons-react'

const artworkGroupOrder = [2, 3, 1, 4, 15, 9, 10, 11, 8, 7, 5, 6, 13, 12, 14]
function groupArtworks(artworks: Artwork[]) {
  const rank = (typeId?: number) => {
    const idx = typeId !== undefined ? artworkGroupOrder.indexOf(typeId) : -1
    return idx === -1 ? artworkGroupOrder.length : idx
  }
  const map = new Map<string, { title: string; order: number; items: Artwork[] }>()
  for (const item of artworks) {
    const order = rank(item.typeId)
    const existing = map.get(item.type)
    if (existing) {
      existing.order = Math.min(existing.order, order)
      existing.items.push(item)
    } else {
      map.set(item.type, { title: item.type, order, items: [item] })
    }
  }
  let start = 0
  return [...map.values()]
    .sort((a, b) => a.order - b.order)
    .map((group) => {
      const entry = { title: group.title, items: group.items, start, count: group.items.length }
      start += group.items.length
      return entry
    })
}
function Media({ game, enriching }: { game: Game; enriching?: boolean }) {
  const [mode, setMode] = useState('Todo')
  const modes = [
    'Todo',
    ...(game.screens.length ? ['Capturas'] : []),
    ...(game.videos.length ? ['Tráilers'] : []),
    ...(game.art.length ? ['Ilustraciones'] : []),
  ]
  const activeMode = modes.includes(mode) ? mode : 'Todo'
  const hasMedia = Boolean(game.screens.length || game.videos.length || game.art.length)
  const trailers = game.videos.map((id, i) => (
    <a key={id} className={d.trailer} href={'https://www.youtube.com/watch?v=' + id}
      target="_blank" rel="noreferrer" aria-label={'Ver vídeo ' + (i + 1) + ' en YouTube'}>
      <img src={'https://img.youtube.com/vi/' + id + '/hqdefault.jpg'} alt=""
        loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true }} />
      <IconPlayerPlayFilled aria-hidden size={42} />
      <span>Tráiler {i + 1} · YouTube</span>
    </a>
  ))
  const fullSize = (url: string) => igdbImageSize(url, 'original')
  const artGroups = groupArtworks(game.artworks)
  const artUrls = artGroups.flatMap((group) => group.items.map((item) => item.url))
  const artLabels = artGroups.flatMap((group) => group.items.map((item) => item.type))
  const allUrls = [...game.screens, ...artUrls]
  return (
    <section className={s.section}>
      <h2>Medios</h2>
      {modes.length > 2 && (
        <div className={d.options}>
          {modes.map((m) => (
            <button type="button" aria-pressed={activeMode === m} key={m} onClick={() => setMode(m)}>
              {m}
            </button>
          ))}
        </div>
      )}
      {!hasMedia ? (
        enriching ? <Skeleton shape="grid" /> : <p>No hay medios disponibles.</p>
      ) : activeMode === 'Todo' ? (
        <Gallery urls={allUrls} title={game.title} fullSize={fullSize}>
          {(renderItems) => (
            <div className={s.stack}>
              {game.screens.length > 0 && (
                <section className={s.section}>
                  <h3>Capturas</h3>
                  <div className={s.gallery}>{renderItems(0, game.screens.length)}</div>
                </section>
              )}
              {game.videos.length > 0 && (
                <section className={s.section}>
                  <h3>Tráilers</h3>
                  <div className={s.gallery}>{trailers}</div>
                </section>
              )}
              {artUrls.length > 0 && (
                <section className={s.section}>
                  <h3>Ilustraciones</h3>
                  <div className={s.gallery}>{renderItems(game.screens.length, artUrls.length)}</div>
                </section>
              )}
            </div>
          )}
        </Gallery>
      ) : activeMode === 'Capturas' ? (
        <div className={s.gallery}>
          <Gallery urls={game.screens} title={game.title} fullSize={fullSize} />
        </div>
      ) : activeMode === 'Tráilers' ? (
        <div className={s.gallery}>{trailers}</div>
      ) : (
        <Gallery urls={artUrls} labels={artLabels} title={game.title} fullSize={fullSize}>
          {(renderItems) => (
            <div className={s.stack}>
              {artGroups.map((group) => (
                <section key={group.title} className={s.section}>
                  <h3>{group.title}</h3>
                  <div className={s.gallery}>{renderItems(group.start, group.count)}</div>
                </section>
              ))}
            </div>
          )}
        </Gallery>
      )}
    </section>
  )
}
type LinkEntry = {
  url: string
  name: string
  hostname: string
  icon: typeof IconLink
  color?: string
}
const linkMeta: Record<number, { name: string; icon: typeof IconLink; group: string; color?: string }> = {
  1: { name: 'Sitio Oficial', icon: IconWorld, group: 'Información oficial' },
  2: { name: 'Wikia', icon: IconBook, group: 'Información oficial', color: '#fa005a' },
  3: { name: 'Wikipedia', icon: IconBook, group: 'Información oficial' },
  4: { name: 'Facebook', icon: IconBrandFacebook, group: 'Sociales y comunidad', color: '#1877f2' },
  5: { name: 'Twitter', icon: IconBrandTwitter, group: 'Sociales y comunidad', color: '#1da1f2' },
  6: { name: 'Twitch', icon: IconBrandTwitch, group: 'Sociales y comunidad', color: '#9146ff' },
  8: { name: 'Instagram', icon: IconBrandInstagram, group: 'Sociales y comunidad', color: '#e1306c' },
  9: { name: 'YouTube', icon: IconBrandYoutube, group: 'Sociales y comunidad', color: '#ff0000' },
  10: { name: 'iPhone', icon: IconBrandApple, group: 'Móvil' },
  11: { name: 'iPad', icon: IconDeviceTablet, group: 'Móvil' },
  12: { name: 'Android', icon: IconBrandAndroid, group: 'Móvil', color: '#3ddc84' },
  13: { name: 'Steam', icon: IconBrandSteam, group: 'Tiendas', color: '#1b9fff' },
  14: { name: 'Reddit', icon: IconBrandReddit, group: 'Sociales y comunidad', color: '#ff4500' },
  15: { name: 'Itch.io', icon: IconDeviceGamepad2, group: 'Tiendas', color: '#fa5c5c' },
  16: { name: 'Epic Games', icon: IconShoppingBag, group: 'Tiendas' },
  17: { name: 'GOG', icon: IconShoppingBag, group: 'Tiendas', color: '#a855f7' },
  18: { name: 'Discord', icon: IconBrandDiscord, group: 'Sociales y comunidad', color: '#5865f2' },
}
const linkGroupIcons: Record<string, typeof IconLink> = {
  Tiendas: IconShoppingBag,
  'Sociales y comunidad': IconUsers,
  'Información oficial': IconWorld,
  Móvil: IconDeviceMobile,
  Otros: IconLink,
}
function describeLink(category: number, hostname: string) {
  const known = linkMeta[category]
  if (known) return known
  const host = hostname.toLowerCase()
  if (/(^|\.)steampowered\.com$/.test(host)) return linkMeta[13]!
  if (/(^|\.)playstation\.com$/.test(host))
    return { name: 'PlayStation Store', icon: IconDeviceGamepad2, group: 'Tiendas', color: '#0070d1' }
  if (/(^|\.)(xbox|microsoft)\.com$/.test(host))
    return { name: 'Xbox Store', icon: IconDeviceGamepad2, group: 'Tiendas', color: '#107c10' }
  if (/(^|\.)nintendo\.com$/.test(host))
    return { name: 'Nintendo eShop', icon: IconDeviceGamepad2, group: 'Tiendas', color: '#e60012' }
  if (/(^|\.)epicgames\.com$/.test(host)) return linkMeta[16]!
  if (/(^|\.)gog\.com$/.test(host)) return linkMeta[17]!
  if (/(^|\.)itch\.io$/.test(host)) return linkMeta[15]!
  if (/(^|\.)igdb\.com$/.test(host)) return { name: 'IGDB', icon: IconWorld, group: 'Otros', color: '#9147ff' }
  return { name: hostname.replace(/^www\./, '') || 'Enlace', icon: IconLink, group: 'Otros' }
}
function collectLinks(game: Game, localize: boolean) {
  const steam = game.steam ?? (game.id < 0 ? -game.id : undefined)
  const websites: Row[] = [...game.websites, { url: game.raw.url }]
  if (steam) websites.push({ url: 'https://store.steampowered.com/app/' + steam + '/', category: 13 })
  const groups = new Map<string, LinkEntry[]>()
  const seen = new Set<string>()
  for (const website of websites) {
    const url = localizedUrl(website.url, localize)
    if (!url || seen.has(url)) continue
    seen.add(url)
    const category = Number(website.category ?? website.type)
    const hostname = new URL(url).hostname
    const { name, icon, group, color } = describeLink(category, hostname)
    const list = groups.get(group) ?? []
    list.push({ url, name, hostname, icon, color })
    groups.set(group, list)
  }
  return groups
}
function Links({ game, enriching }: { game: Game; enriching?: boolean }) {
  const localize = useCatalogSettings().localize_links
  const groups = collectLinks(game, localize)
  if (groups.size === 0) {
    return (
      <section className={s.section}>
        <h2>Enlaces</h2>
        {enriching ? <Skeleton shape="lines" /> : <p>No hay enlaces disponibles.</p>}
      </section>
    )
  }
  return (
    <div className={d.linkSections}>
      {['Tiendas', 'Sociales y comunidad', 'Información oficial', 'Móvil', 'Otros'].map((label) => {
        const list = groups.get(label)
        if (!list) return null
        const GroupIcon = linkGroupIcons[label] ?? IconLink
        return (
          <section key={label} className={d.linkGroup}>
            <h2 className={d.linkHeading}>
              <GroupIcon size={20} aria-hidden />
              {label}
            </h2>
            <ul className={d.linkGrid}>
              {list.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.url}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className={d.linkCard}
                      style={item.color ? ({ '--link-brand': item.color } as CSSProperties) : undefined}
                    >
                      <i className={d.linkIcon} aria-hidden>
                        <Icon size={20} />
                      </i>
                      <span className={d.linkMeta}>
                        <strong>{item.name}</strong>
                        <small>{item.hostname}</small>
                      </span>
                      <IconExternalLink size={16} aria-hidden className={d.linkArrow} />
                    </a>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
function Related({ game, enriching }: { game: Game; enriching?: boolean }) {
  const query = useRead('related', [game.id], (signal) => related(game, signal), game.id > 0 && !enriching)
  return (
    <section className={s.section}>
      <h2>Juegos relacionados</h2>
      {enriching ? (
        <Skeleton shape="grid" />
      ) : game.id > 0 ? (
        <Read query={query} shape="grid">
          {(list) =>
            list.length ? (
              [
                8,
                9,
                4,
                2,
                1,
                10,
                11,
                14,
                3,
                13,
                6,
                7,
                12,
                5,
                0,
                ...new Set(list.map((g) => g.category).filter((c) => c > 14)),
              ].map((category) => {
                const group = list.filter((g) => g.category === category)
                const label = filterOptions.game_type.find(([code]) => code === category)?.[1] || 'Otros'
                return group.length ? (
                  <section key={category} className={s.section}>
                    <h3>{group.length > 1 ? `${label} (${group.length})` : label}</h3>
                    <GameGrid
                      list={group}
                      caption={(g) => (g.release ? <small>{g.release.slice(0, 4)}</small> : null)}
                    />
                  </section>
                ) : null
              })
            ) : (
              <p>No hay juegos relacionados.</p>
            )
          }
        </Read>
      ) : (
        <p>No hay juegos relacionados.</p>
      )}
    </section>
  )
}
function Reviews({ list }: { list: Row[] }) {
  const [limit, setLimit] = useState(5)
  return list.length ? (
    <>
    <ul className={s.notes}>
      {list.slice(0, limit).map((row) => {
        const author = str(row.stash_user_display_name) || 'Usuario de Stash'
        const avatar = httpUrl(row.stash_user_avatar_url)
        const rawDate = str(row.stash_created_at) || str(row.created_at)
        const date = printedDate(rawDate)
        return (
          <li key={String(row.id)} className={d.stashCard}>
            <div className={d.stashHeader}>
              <strong className={d.stashAuthor}>
                {avatar ? (
                  <img src={avatar} alt="" width="32" height="32"
                    loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true }} />
                ) : (
                  <b aria-hidden>{author.slice(0, 1).toUpperCase()}</b>
                )}
                <span>{author}</span>
              </strong>
              {row.rating != null && (
                <span className={d.stashRating}>
                  <IconStarFilled size={13} aria-hidden />
                  {Number(row.rating).toLocaleString('es-ES', { maximumFractionDigits: 1 })}
                </span>
              )}
              {date && (
                <time className={d.stashDate} dateTime={rawDate}>
                  {date}
                </time>
              )}
            </div>
            {str(row.comment) && <p className={d.stashCopy}>{str(row.comment)}</p>}
          </li>
        )
      })}
    </ul>
    {limit < list.length && (
      <Button variant="outline" onClick={() => setLimit((value) => value + 5)}>Ver más reseñas</Button>
    )}
    </>
  ) : (
    <p>No hay reseñas.</p>
  )
}
function Community({ game }: { game: Game }) {
  const client = useQueryClient()
  const stash = useRead(
    'stash-reviews',
    [game.id],
    (signal) =>
      stashReviews(game.id, signal, (fresh) =>
        client.setQueryData(catalogKey('stash-reviews', game.id), fresh),
      ),
    game.id > 0,
  )
  return (
    <div className={s.stack}>
      {game.id > 0 && (
        <section className={s.section}>
          <h2>Comunidad Stash</h2>
          <Read query={stash} shape="feed">
            {(list) => <Reviews key={game.id} list={list} />}
          </Read>
        </section>
      )}
    </div>
  )
}
function ReviewPreview() {
  return (
    <div className={d.mine} aria-hidden>
      <Bone width="60%" height="1.1rem" />
      <Bone width="85%" height=".85rem" />
      <Bone height="1rem" />
    </div>
  )
}
function PeoplePreview() {
  return (
    <div aria-hidden>
      {[1, 2].map((n) => (
        <div key={n} className={d.previewPerson}>
          <Bone width="2.4rem" height="2.4rem" round />
          <div>
            <Bone width="50%" height=".9rem" />
            <Bone width="82%" height=".75rem" />
          </div>
        </div>
      ))}
    </div>
  )
}
function OwnReviews({ list, game }: { list: Row[]; game: number }) {
  const owner = useAccount().user.id
  const tab = useCatalogTab()
  if (!list.length) return null
  return (
    <section className={d.owners}>
      <h2>
        <IconStarFilled size={17} aria-hidden /> Mis reseñas
      </h2>
      <ul>
        {list.map((row) => {
          const contents = (
            <>
              <ReviewSummary review={row} variant="compact" />
              {str(row.comment) && <p>{str(row.comment)}</p>}
              <time className={d.published}>{printedDate(localDay(str(row.created_at)))}</time>
            </>
          )
          return (
            <li key={String(row.id)} className={d.entry}>
              <div className={d.entryHead}>
                <ReviewState review={row} />
                <ReviewToolbar owner={owner} review={{ ...row, game_id: game, user_id: owner }} inline />
              </div>
              {uuid.test(str(row.id)) ? (
                <Link className={d.mine} to={tab + '/resena/' + row.id}>{contents}</Link>
              ) : (
                <div className={d.mine}>{contents}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
function Owners({ game }: { game: Game }) {
  const owner = useAccount().user.id
  const tab = useCatalogTab()
  const navigate = useNavigate()
  const [selected, select] = useState('')
  const review = useRead(
    'friend-review',
    [game.id, selected, owner],
    (signal) => friendReview(game.id, selected, signal),
    !!selected,
  )
  const reviewId = review.data
  useEffect(() => {
    if (selected && reviewId && uuid.test(reviewId)) {
      void navigate(tab + '/resena/' + reviewId)
    }
  }, [selected, reviewId, navigate, tab])
  const friends = useRead(
    'friends-game',
    [game.id, owner],
    (signal) => friendsWithGame(game.id, owner, signal),
  )
  if (friends.data !== undefined && friends.data.length === 0) return null
  return (
    <section className={d.owners}>
      <h2>
        <IconUsers size={19} aria-hidden /> Quién lo tiene
      </h2>
      {selected &&
        (review.isError ? (
          <p role="alert">No se pudo cargar la actividad.</p>
        ) : (
          <p role="status">
            {reviewId === null ? 'Este estado no tiene una reseña asociada.' : 'Buscando reseña…'}
          </p>
        ))}
      <Read query={friends} pending={<PeoplePreview />}>
        {(list) => (
          <ul>
            {list.map((row) => {
              const profile = object(row.users)
              const name = str(profile.display_name) || str(profile.username)
              const avatar = httpUrl(profile.avatar_url)
              const showRating =
                row.rating != null && ['beaten', 'completed'].includes(statusOf(row.status) ?? '')
              return (
                <li key={str(profile.id)}>
                  {uuid.test(str(profile.id)) ? (
                    <button
                      type="button"
                      className={d.friend}
                      onClick={() =>
                        selected === profile.id ? void review.refetch() : select(str(profile.id))
                      }
                    >
                      {avatar ? (
                        <MediaImage src={avatar} alt="" width="34" height="34" loading="lazy" />
                      ) : (
                        <b aria-hidden>{name.slice(0, 1)}</b>
                      )}
                      <span>
                        {name}
                        <small>
                          {reviewStatus(row) || str(row.status)}
                          {showRating && ' · ' + String(row.rating)}
                        </small>
                      </span>
                    </button>
                  ) : (
                    name + ' · ' + (reviewStatus(row) || str(row.status))
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Read>
    </section>
  )
}
const sections = {
  informacion: 'Información',
  medios: 'Medios',
  enlaces: 'Enlaces',
  relacionados: 'Relacionados',
  comunidad: 'Comunidad',
}
function Backdrop({ game }: { game: Game }) {
  const captures = game.screens.map((url) => igdbImageSize(url, '1080p'))
  const first = game.backdrop || captures[0] || ''
  const [lastFirst, setLastFirst] = useState(first)
  const [src, setSrc] = useState(first)
  const [previous, setPrevious] = useState('')
  if (first !== lastFirst) {
    setLastFirst(first)
    if (first && src !== first) {
      setPrevious(src && previous ? src : '')
      setSrc(first)
    } else if (!first) {
      setPrevious('')
      setSrc('')
    }
  }
  const screens = captures.join('\n')
  useEffect(() => {
    if (!screens) return
    const timer = setInterval(() => {
      if (document.hidden || reduceMotion()) return
      const choices = screens.split('\n').filter((url) => url !== src)
      const next = choices[Math.floor(Math.random() * choices.length)]
      if (next) {
        setPrevious(src)
        setSrc(next)
      }
    }, 8500)
    return () => clearInterval(timer)
  }, [screens, src])
  return (
    <div className={d.scenery}>
      {previous && previous !== src && <img src={previous} key={'prev:' + previous} data-prev="" alt="" />}
      {src && (
        <img
          src={src}
          key={src}
          alt=""
          fetchPriority="high"
          decoding="async"
          onLoad={(e) => {
            e.currentTarget.dataset.ready = 'true'
            if (reduceMotion()) setPrevious(src)
          }}
          onAnimationEnd={() => setPrevious(src)}
          onError={(e) => {
            const fallback = captures[0]
            if (src === game.backdrop && fallback && fallback !== src) {
              setSrc(fallback)
              return
            }
            e.currentTarget.hidden = true
          }}
        />
      )}
    </div>
  )
}
function useOwnReviews(id: number, owner: string) {
  return useRead('own-reviews', [id, owner], (signal) => ownReviews(id, owner, signal))
}
function DetailCover({ cover, title }: { cover: string; title: string }) {
  const large = igdbImageSize(cover, 'cover_big_2x')
  const [ready, setReady] = useState('')
  // Keep the cached card visible during the flight and if the larger image fails.
  useEffect(() => {
    if (large === cover) return
    const image = new Image()
    let active = true
    image.src = large
    void image.decode().then(() => { if (active) setReady(large) }, () => {})
    return () => { active = false }
  }, [large, cover])
  const src = ready === large ? large : cover
  return (
    <Gallery urls={[src]} title={title}
      fullSize={(url) => igdbImageSize(url, 'original')}
      cover={{ className: d.cover, art: <Art src={src} lazy={false} /> }} />
  )
}
function Sheet({
  game,
  cover,
  own,
  enriching,
}: {
  game: Game
  cover: string
  own: ReturnType<typeof useOwnReviews>
  enriching?: boolean
}) {
  const [params] = useSearchParams()
  const tab = useCatalogTab()
  const selected = params.get('vista') ?? ''
  const view = Object.hasOwn(sections, selected) ? selected : 'informacion'
  useEffect(() => {
    document.title = game.title + ' · Corpus'
  }, [game.title])
  function panel(id: string) {
    const next = new URLSearchParams(params)
    if (id === 'informacion') next.delete('vista')
    else next.set('vista', id)
    return { search: next.toString() }
  }
  const localize = useCatalogSettings().localize_links
  const original =
    game.parent || game.version || gameId(game.raw.remake_of) || gameId(game.raw.remaster_of)
  const category = game.category ? filterOptions.game_type.find(([id]) => id === game.category)?.[1] : undefined
  const showPublisher =
    Boolean(game.publisher.name) &&
    game.publisher.name.toLowerCase() !== game.developer.name.toLowerCase()
  const visibleSections = Object.entries(sections).filter(([id]) => {
    if (id === view) return true
    if (id === 'medios')
      return Boolean(enriching || game.screens.length || game.videos.length || game.art.length)
    if (id === 'enlaces') return Boolean(enriching || collectLinks(game, localize).size > 0)
    if (id === 'relacionados' || id === 'comunidad') return game.id > 0
    return true
  })
  return (
    <article data-bleed data-top-art className={d.sheet}>
      <Backdrop game={game} />
      <PageBar className={d.topBar} fallback={tab} caption={game.title} overlay />
      <aside className={d.side}>
        {cover ? (
          <DetailCover cover={cover} title={game.title} />
        ) : (
          <div className={d.cover}><Art src="" /></div>
        )}
        <div className={d.actions}>
          <Suspense fallback={<Skeleton shape="button" />}>
            <ReviewEditor game={game} latest={own.data?.[0]} />
          </Suspense>
        </div>
        <div className={d.extras}>
          <Read
            query={own}
            pending={
              <div className={d.owners}>
                <Bone width="72%" height="1.25rem" />
                <ReviewPreview />
              </div>
            }
          >
            {(list) => <OwnReviews list={list} game={game.id} />}
          </Read>
          <Owners game={game} />
        </div>
      </aside>
      <header className={d.head}>
        <div className={d.badges}>
          {category && <span>{category}</span>}
          {original && original !== game.id && (
            <Link to={tab + '/' + original}>
              Ver juego original <IconArrowUpRight size={16} aria-hidden />
            </Link>
          )}
        </div>
        <h1>{game.title}</h1>
        {game.release && (
          <div className={d.byline}>
            <IconCalendarEvent size={17} aria-hidden />
            {printedDate(game.release)}
          </div>
        )}
        <div className={d.byline}>
          {game.developer.name && (
            <span>
              Estudio · <GroupLink item={game.developer} kind="estudio" />
            </span>
          )}
          {showPublisher && (
            <span>
              Distribuidora · <GroupLink item={game.publisher} kind="editor" />
            </span>
          )}
        </div>
      </header>
      <div className={d.panels}>
        <GameTabs>
          <SectionNav className={s.switcher} current={view} label="Secciones de la ficha">
            {visibleSections.map(([id, label]) => (
              <SectionLink key={id} aria-current={id === view ? 'page' : undefined} to={panel(id)}>
                {label}
              </SectionLink>
            ))}
          </SectionNav>
        </GameTabs>
        <SectionPanel current={view} order={Object.keys(sections)}>
          {view === 'informacion' ? (
            <DetailInfo game={game} />
          ) : view === 'medios' ? (
            <Media game={game} enriching={enriching} />
          ) : view === 'enlaces' ? (
            <Links game={game} enriching={enriching} />
          ) : view === 'relacionados' ? (
            <Related game={game} enriching={enriching} />
          ) : (
            <Community game={game} />
          )}
        </SectionPanel>
      </div>
    </article>
  )
}
function LoadGame({ id }: { id: number }) {
  const owner = useAccount().user.id
  const { state } = useLocation()
  const [preview] = useState(() => httpUrl(state?.cover))
  const [params] = useSearchParams()
  const own = useOwnReviews(id, owner)
  const bundleId = params.get('bundle')
  const stored = useRead('game-record', [id], (signal) => catalogRow(id, signal))
  const bundle = useRead(
    'bundle',
    [bundleId],
    (signal) => loadBundle(bundleId!, signal),
    Boolean(bundleId && id < 0 && !stored.isPending && !stored.data),
  )
  const bundled = bundle.data?.tiers
    .flatMap((tier) => tier.items)
    .map(bundleGame)
    .find((g) => g?.id === id)
  const preconnectIgdb = id > 0 && !String(import.meta.env.VITE_SUPABASE_URL ?? '').includes('.corpus.test')
  const remote = useRead(
    'game-igdb',
    [id],
    async (signal) => {
      const list = await igdb('fields ' + detailFields + '; where id = ' + id + '; limit 1;', signal)
      const match = list.find((row) => gameId(row.id) === id) ?? null
      const parsed = parseGame(match)
      const hero = parsed?.backdrop || (parsed?.screens[0] ? igdbImageSize(parsed.screens[0], '1080p') : '')
      if (hero) {
        const preload = new Image()
        preload.fetchPriority = 'high'
        preload.decoding = 'async'
        preload.src = hero
      }
      return match
    },
    id > 0,
  )
  const enriched = parseGame(remote.data)
  useRead(
    'backfill',
    [id, owner],
    (signal) => backfill(enriched!, stored.data!, signal),
    Boolean(enriched && stored.data),
  )
  if (
    stored.isPending ||
    (id > 0 && remote.isPending && !stored.data) ||
    (id < 0 && bundleId && !stored.data && bundle.isPending)
  )
    return (
      <div className={s.stack}>
        {preconnectIgdb && <link rel="preconnect" href="https://images.igdb.com" crossOrigin="" />}
        <div className={d.sheet} data-bleed data-top-art data-skeleton="detail" role="status" aria-busy="true">
          <span className="srOnly">Cargando ficha…</span>
          <div className={d.scenery} />
          <div className={d.side}>
            <div className={d.cover} data-poster data-detail-cover>
              {preview ? <Art src={preview} lazy={false} /> : <Bone />}
            </div>
            <div className={d.actions}>
              <Bone height="44px" />
            </div>
            <div className={d.extras}>
              {(own.isPending || !!own.data?.length) && (
                <div className={d.owners}>
                  <Bone width="72%" height="1.25rem" />
                  {Array.from({ length: Math.min(3, own.data?.length ?? 1) }, (_, i) => (
                    <ReviewPreview key={i} />
                  ))}
                </div>
              )}
              <div className={d.owners}>
                <Bone width="86%" height="1.25rem" />
                <PeoplePreview />
              </div>
            </div>
          </div>
          <div className={d.head}>
            <Bone width="6rem" height="2.15rem" />
            <Bone width="65%" />
            <Bone width="48%" />
            <Bone width="75%" />
          </div>
          <div className={d.panels}>
            <Bone width="min(100%, 30rem)" height="3rem" />
            <div className={s.info}>
              {[1, 2, 3, 4].map((n) => (
                <section key={n} className={s.section}>
                  <Bone width="43%" height="1.2rem" />
                  <Bone width="64%" height="2.1rem" />
                </section>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  const game =
    stored.data || remote.data
      ? parseGame({
          ...stored.data,
          ...Object.fromEntries(
            Object.entries(remote.data ?? {}).filter(([, v]) => v != null && (!Array.isArray(v) || v.length)),
          ),
        })
      : bundled
  const failed = stored.isError || (id > 0 && remote.isError) || bundle.isError
  return (
    <div className={s.stack}>
      {preconnectIgdb && <link rel="preconnect" href="https://images.igdb.com" crossOrigin="" />}
      {failed && (
        <div className={s.feedback}>
          <p role="alert">No se pudo consultar una fuente de la ficha.</p>
          <Button
            variant="outline"
            onClick={() => {
              if (stored.isError) void stored.refetch()
              if (remote.isError) void remote.refetch()
              if (bundle.isError) void bundle.refetch()
            }}
          >
            Reintentar
          </Button>
        </div>
      )}
      {game ? (
        <Sheet game={game} cover={game.cover || preview} own={own} enriching={id > 0 && remote.isPending} />
      ) : (
        <>
          <PageBar fallback="/buscar" label="Volver a Explorar" />
          <h1>{failed ? 'Ficha pendiente de cargar' : 'Juego no disponible'}</h1>
        </>
      )}
    </div>
  )
}
export function Detail() {
  const { id } = useParams()
  if (id && uuid.test(id))
    return (
      <Suspense fallback={<ProfileSkeleton mine={false} />}>
        <PublicProfile key={id} target={id} />
      </Suspense>
    )
  const valid = id && /^-?\d+$/.test(id) && gameId(id)
  return valid ? <LoadGame key={valid} id={valid} /> : <h1>Página no disponible</h1>
}
