import { ProfileSkeleton } from '../library/ProfileSkeleton'
import { Bone, Skeleton } from '../../ui/Skeleton'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAccount } from '../account/AccountLayout'
import { Button } from '../../ui/Primitives'
import { ReviewToolbar } from '../library/ReviewToolbar'
import { Gallery } from '../../ui/Gallery'
import { SectionNav } from '../../ui/SectionNav'
import { Art, printedDate, Read, useCatalogSettings, useCatalogTab, useRead } from './CatalogUI'
import { GameGrid } from './GameGrid'
import { catalogRow, igdb } from './api'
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
import { bundleGame, gameId, httpUrl, localizedUrl, object, parseGame, statusLabels, str } from './model'
import { loadBundle } from './homeRepository'
import { localDay, reviewStatus } from '../library/reviewModel'
import { uuid } from '../library/profileModel'
const ReviewEditor = lazy(async () => ({ default: (await import('../library/ReviewEditor')).ReviewEditor }))
const PublicProfile = lazy(async () => ({ default: (await import('../library/Profile')).Profile }))
import type { Game, Row } from './model'
import { detailFields } from './queries'
import s from './catalog.module.css'
import d from './detail.module.css'
import { IconStarFilled, IconArrowUpRight, IconCalendarEvent, IconUsers } from '@tabler/icons-react'

function Media({ game }: { game: Game }) {
  const [mode, setMode] = useState('Todo')
  const gallery =
    mode === 'Capturas'
      ? game.screens
      : mode === 'Ilustraciones'
        ? game.art
        : mode === 'Tráilers'
          ? []
          : [...game.screens, ...game.art]
  const modes = [
    'Todo',
    ...(game.screens.length ? ['Capturas'] : []),
    ...(game.videos.length ? ['Tráilers'] : []),
    ...(game.art.length ? ['Ilustraciones'] : []),
  ]
  return (
    <section className={s.section}>
      <h2>Medios</h2>
      {modes.length > 2 && (
        <div className={d.options}>
          {modes.map((m) => (
            <button type="button" aria-pressed={mode === m} key={m} onClick={() => setMode(m)}>
              {m}
            </button>
          ))}
        </div>
      )}
      {!gallery.length && !game.videos.length && <p>No hay medios disponibles.</p>}
      <div className={s.gallery}>
        <Gallery urls={gallery} title={game.title} />
      </div>
      {(mode === 'Todo' || mode === 'Tráilers') &&
        game.videos.map((id, i) => (
          <a key={id} href={'https://www.youtube.com/watch?v=' + id} target="_blank" rel="noreferrer">
            Ver vídeo {i + 1} en YouTube
          </a>
        ))}
    </section>
  )
}
function Links({ game }: { game: Game }) {
  const localize = useCatalogSettings().localize_links
  const steam = game.steam ?? (game.id < 0 ? -game.id : undefined)
  const websites: Row[] = [...game.websites, { url: game.raw.url }]
  if (steam) websites.push({ url: 'https://store.steampowered.com/app/' + steam + '/', category: 13 })
  const groups = new Map<string, string[]>()
  const seen = new Set<string>()
  for (const website of websites) {
    const url = localizedUrl(website.url, localize)
    if (!url || seen.has(url)) continue
    seen.add(url)
    const category = Number(website.category ?? website.type)
    const hostname = new URL(url).hostname
    let label = 'Otros'
    if (
      [13, 15, 16, 17].includes(category) ||
      /(^|\.)(steampowered|playstation|xbox|nintendo)\.com$/.test(hostname)
    )
      label = 'Tiendas'
    else if ([4, 5, 6, 8, 9, 14, 18].includes(category)) label = 'Sociales y comunidad'
    else if ([1, 2, 3].includes(category)) label = 'Información oficial'
    else if ([10, 11, 12].includes(category)) label = 'Móvil'
    const list = groups.get(label) ?? []
    list.push(url)
    groups.set(label, list)
  }
  return (
    <section className={s.section}>
      <h2>Enlaces</h2>
      {groups.size === 0 && <p>No hay enlaces disponibles.</p>}
      {['Tiendas', 'Sociales y comunidad', 'Información oficial', 'Móvil', 'Otros'].map((label) => {
        const list = groups.get(label)
        return (
          list && (
            <div key={label}>
              <h3>{label}</h3>
              <ul>
                {list.map((url) => (
                  <li key={url}>
                    <a href={url} target="_blank" rel="noreferrer">
                      {new URL(url).hostname}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )
        )
      })}
    </section>
  )
}
function Related({ game }: { game: Game }) {
  const query = useRead('related', [game.id], (signal) => related(game, signal), game.id > 0)
  return (
    <section className={s.section}>
      <h2>Juegos relacionados</h2>
      {game.id > 0 ? (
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
                return group.length ? (
                  <section key={category} className={s.section}>
                    <h3>{filterOptions.game_type.find(([code]) => code === category)?.[1] || 'Otros'}</h3>
                    <GameGrid list={group} />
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
      {list.slice(0, limit).map((row) => (
        <li key={String(row.id)}>
          <strong className={d.stashAuthor}>
            {httpUrl(row.stash_user_avatar_url) && (
              <img src={httpUrl(row.stash_user_avatar_url)} alt="" width="32" height="32"
                loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true }} />
            )}
            {str(row.stash_user_display_name) || 'Usuario de Stash'}
          </strong>
          <p>
            {printedDate(str(row.stash_created_at) || str(row.created_at))}
            {row.rating != null && ' · ' + String(row.rating) + '/10'}
          </p>
          <p className={s.copy}>{str(row.comment)}</p>
        </li>
      ))}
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
  const owner = useAccount().user?.id
  const stash = useRead(
    'stash-reviews',
    [game.id],
    (signal) => stashReviews(game.id, signal),
    Boolean(owner) && game.id > 0,
  )
  if (!owner)
    return (
      <p>
        <Link to="/cuenta/entrar">Inicia sesión</Link> para ver las reseñas y quién tiene este juego.
      </p>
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
  const owner = useAccount().user?.id
  const tab = useCatalogTab()
  if (!list.length) return null
  return (
    <section className={d.owners}>
      <h2>
        <IconStarFilled size={17} aria-hidden /> Mis reseñas
      </h2>
      <ul>
        {list.map((row) => {
          const content = (
            <>
              <strong>
                {reviewStatus(row) || 'Partida'} {row.rating != null && ' · ' + String(row.rating) + '/10'}
              </strong>
              <small>
                {[str(row.platform), printedDate(localDay(str(row.created_at)))].filter(Boolean).join(' · ')}
              </small>
              {str(row.comment) && <span>{str(row.comment)}</span>}
            </>
          )
          return (
            <li key={String(row.id)} className={d.entry}>
              {uuid.test(str(row.id)) ? (
                <Link className={d.mine} to={tab + '/resena/' + row.id}>
                  {content}
                </Link>
              ) : (
                <div className={d.mine}>{content}</div>
              )}
              <ReviewToolbar owner={owner} review={{ ...row, game_id: game, user_id: owner }} inline />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
function Owners({ game }: { game: Game }) {
  const owner = useAccount().user?.id
  const tab = useCatalogTab()
  const navigate = useNavigate()
  const [selected, select] = useState('')
  const review = useRead(
    'friend-review',
    [game.id, selected, owner],
    (signal) => friendReview(game.id, selected, signal),
    !!selected && !!owner,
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
    (signal) => friendsWithGame(game.id, owner!, signal),
    Boolean(owner),
  )
  if (!owner) return null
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
        {(list) =>
          list.length ? (
            <ul>
              {list.map((row) => {
                const profile = object(row.users)
                const name = str(profile.display_name) || str(profile.username)
                const avatar = httpUrl(profile.avatar_url)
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
                          <img src={avatar} alt="" width="34" height="34" loading="lazy" />
                        ) : (
                          <b aria-hidden>{name.slice(0, 1)}</b>
                        )}
                        <span>
                          {name}
                          <small>
                            {statusLabels[str(row.status)] || str(row.status)}
                            {row.rating != null && ' · ' + String(row.rating) + '/10'}
                          </small>
                        </span>
                      </button>
                    ) : (
                      name + ' · ' + (statusLabels[str(row.status)] || str(row.status))
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p>Ningún amigo lo tiene.</p>
          )
        }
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
  const first = game.art[0] || game.screens[0] || game.cover
  const [src, setSrc] = useState(first)
  const [previous, setPrevious] = useState(first)
  const screens = game.screens.join('\n')
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    if (!screens) return
    const timer = setInterval(() => {
      if (document.hidden || motion.matches) return
      const choices = screens.split('\n').filter((url) => url !== src)
      const next = choices[Math.floor(Math.random() * choices.length)]
      if (next) setSrc(next)
    }, 8500)
    return () => clearInterval(timer)
  }, [screens, src])
  return (
    <div className={d.scenery}>
      {previous && previous !== src && <img src={previous} key={previous} alt="" />}
      {src && (
        <img
          src={src}
          key={src}
          alt=""
          fetchPriority="high"
          onLoad={(e) => {
            e.currentTarget.dataset.ready = 'true'
          }}
          onAnimationEnd={() => setPrevious(src)}
          onError={(e) => {
            e.currentTarget.hidden = true
          }}
        />
      )}
    </div>
  )
}
function useOwnReviews(id: number, owner?: string) {
  return useRead('own-reviews', [id, owner], (signal) => ownReviews(id, owner!, signal), Boolean(owner))
}
function Sheet({ game, own }: { game: Game; own: ReturnType<typeof useOwnReviews> }) {
  const owner = useAccount().user?.id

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
  const original = game.parent || game.version
  const category = filterOptions.game_type.find(([id]) => id === game.category)?.[1]
  return (
    <article data-bleed className={d.sheet}>
      <Backdrop game={game} />
      <aside className={d.side}>
        <Link to={panel('informacion')} aria-label={'Ficha de ' + game.title} className={d.cover}>
          <Art src={game.cover} lazy={false} />
        </Link>
        <div className={d.actions}>
          <Suspense fallback={<Skeleton shape="button" />}>
            <ReviewEditor game={game} latest={own.data?.[0]} />
          </Suspense>
        </div>
        <div className={d.extras}>
          {owner && (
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
          )}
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
          {game.publisher.name && (
            <span>
              Distribuidora · <GroupLink item={game.publisher} kind="editor" />
            </span>
          )}
        </div>
      </header>
      <div className={d.panels}>
        <SectionNav className={s.switcher} current={view} label="Secciones de la ficha">
          {Object.entries(sections).map(([id, label]) => (
            <Link key={id} aria-current={id === view ? 'page' : undefined} preventScrollReset to={panel(id)}>
              {label}
            </Link>
          ))}
        </SectionNav>
        {view === 'informacion' ? (
          <DetailInfo game={game} />
        ) : view === 'medios' ? (
          <Media game={game} />
        ) : view === 'enlaces' ? (
          <Links game={game} />
        ) : view === 'relacionados' ? (
          <Related game={game} />
        ) : (
          <Community game={game} />
        )}
      </div>
    </article>
  )
}
function LoadGame({ id }: { id: number }) {
  const owner = useAccount().user?.id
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
  const remote = useRead(
    'game-igdb',
    [id],
    async (signal) => {
      const list = await igdb('fields ' + detailFields + '; where id = ' + id + '; limit 1;', signal)
      return list.find((row) => gameId(row.id) === id) ?? null
    },
    id > 0,
  )
  const enriched = parseGame(remote.data)
  useRead(
    'backfill',
    [id, owner],
    (signal) => backfill(enriched!, stored.data!, signal),
    Boolean(owner && enriched && stored.data),
  )
  if (
    stored.isPending ||
    (id > 0 && remote.isPending) ||
    (id < 0 && bundleId && !stored.data && bundle.isPending)
  )
    return (
      <div className={s.stack}>
        <div className={d.sheet} data-bleed data-skeleton="detail" role="status" aria-busy="true">
          <span className="srOnly">Cargando ficha…</span>
          <div className={d.scenery} />
          <div className={d.side}>
            <div className={d.cover} data-poster>
              <Bone />
            </div>
            <div className={d.actions}>
              <Bone height="44px" />
            </div>
            {owner && (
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
            )}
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
        <Sheet game={game} own={own} />
      ) : (
        <div>
          <h1>{failed ? 'Ficha pendiente de cargar' : 'Juego no disponible'}</h1>
          <Link to="/buscar">Volver a Explorar</Link>
        </div>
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
