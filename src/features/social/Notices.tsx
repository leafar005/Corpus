import { MediaImage } from '../../ui/MediaImage'
import { PageBar } from '../../ui/BackButton'
import { SettingsLink } from '../../ui/SettingsLink'
import { PushSettings } from '../../platform/PushSettings'
import { WindowList } from './WindowList'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import {
  IconAdjustmentsHorizontal, IconArrowBackUp, IconBell, IconChevronRight, IconDeviceGamepad2,
  IconHeartFilled, IconMessageCircle, IconPackage, IconUserCheck, IconUserPlus,
} from '@tabler/icons-react'
import { allPages, assertOwner } from '../library/data'
import { useInfiniteQuery, type QueryClient } from '@tanstack/react-query'
import { previewImages } from './previewImages'
import { Link, useNavigate } from 'react-router'
import { getBackend } from '../../data/backend'
import { Button } from '../../ui/Primitives'
import { LoadMore } from '../../ui/LoadMore'
import { useAccount } from '../account/AccountLayout'
import { Art, Read, useRead, printedDate, useCatalogTab } from '../catalog/CatalogUI'
import { catalogKey } from '../catalog/api'
import { str, object, httpUrl, type Row } from '../catalog/model'
import { activityAge, destination, nameOf, before, pageOf } from './model'
import { directoryByIds } from './activity'
import { noticeContext } from './noticeContext'
import { useAction } from './sync'
import { options, type Preferences, type Notice, type Cursor } from './tables'
import s from './social.module.css'
import n from './notices.module.css'

type Item = Notice & { users: Row | null }
async function notices(owner: string, cursor: Cursor | null, signal: AbortSignal, client: QueryClient) {
  let query = getBackend()
    .from('notifications')
    .select(
      'id,recipient_id,actor_id,type,post_id,review_id,comment_id,metadata,created_at,read_at,users!notifications_actor_id_fkey(id,username,display_name,avatar_url)',
    )
    .eq('recipient_id', owner)
  if (cursor) query = query.or(before(cursor))
  const { data } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(30)
    .abortSignal(signal)
    .throwOnError()
  const items = data as unknown as Item[]
  if (!cursor) previewImages(client, items)
  // El perfil está restringido hasta que se acepte la solicitud. Resolver en
  // lote solo los nombres que se muestran en el directorio de descubrimiento.
  const missing = items.flatMap(item => !item.users && item.actor_id && item.type === 'friend_request'
    ? [item.actor_id] : [])
  if (missing.length) {
    try {
      const people = await directoryByIds([...new Set(missing)], signal)
      const directory = new Map(people.map((person) => [str(person.id), person]))
      for (const item of items) {
        if (item.type === 'friend_request' && item.actor_id) item.users ??= directory.get(item.actor_id) ?? null
      }
    } catch {
      // Keep notifications visible even if the directory lookup fails.
    }
  }
  return pageOf(await noticeContext(items, signal), 30)
}
const kinds: Record<string, typeof IconBell> = {
  like: IconHeartFilled, comment: IconMessageCircle, reply: IconArrowBackUp,
  friend_request: IconUserPlus, friend_request_accepted: IconUserCheck,
  new_bundle: IconPackage, bundle_expiring: IconPackage,
  wishlist_release: IconDeviceGamepad2, game_release: IconDeviceGamepad2,
  friend_started_playing: IconDeviceGamepad2, friend_finished_game: IconDeviceGamepad2,
  friend_wishlisted_game: IconDeviceGamepad2,
}
function description(item: Item) {
  const meta = object(item.metadata)
  const title = str(meta.game_title)
  const group = Number(meta.games_count) > 1
  const game = title && <strong>{title}</strong>
  const what = group ? <>tu publicación de <strong>{Number(meta.games_count)} juegos</strong></>
    : game ? <>tu reseña de {game}</> : 'tu publicación'
  switch (item.type) {
    case 'like':
      return <>le ha dado «Me gusta» a {what}</>
    case 'comment':
      return <>ha comentado {what}</>
    case 'reply':
      return <>ha respondido a tu comentario{group ? <> en una publicación de {Number(meta.games_count)} juegos</>
        : game && <> sobre {game}</>}</>
    case 'friend_started_playing':
      return <>ha empezado a jugar a {game || 'un juego'}</>
    case 'friend_finished_game':
      return <>ha completado {game || 'un juego'}</>
    case 'friend_wishlisted_game':
      return <>ha añadido {game || 'un juego'} a su lista de deseos</>
    case 'friend_request':
      return 'te ha enviado una solicitud de amistad'
    case 'friend_request_accepted':
      return 'ha aceptado tu solicitud de amistad'
    case 'new_bundle':
      return 'nuevo bundle disponible' + (str(meta.bundle_title) ? ': ' + str(meta.bundle_title) : '')
    case 'bundle_expiring':
      return 'últimas horas para ' + (str(meta.bundle_title) || 'un bundle activo')
    case 'wishlist_release':
    case 'game_release':
      return game ? <>· {game} ya está disponible</> : '· Nuevo lanzamiento disponible'
    default:
      return !item.users && str(meta.game_title)
        ? 'novedad sobre ' + str(meta.game_title)
        : 'ha compartido una novedad'
  }
}
function NoticeRow({ item, fresh, busy, path, read }: {
  item: Item
  fresh: boolean
  busy: boolean
  path: string
  read: (item: Item, path?: string) => void
}) {
  const id = useId()
  const meta = object(item.metadata)
  const system = !item.users && Boolean(meta.game_id || meta.bundle_title ||
    ['new_bundle', 'bundle_expiring', 'wishlist_release', 'game_release'].includes(item.type))
  const name = system ? 'Corpus' : nameOf(item.users ?? {})
  const avatar = httpUrl(item.users?.avatar_url)
  const cover = httpUrl(meta.game_cover_url)
  const snippet = str(meta.comment_snippet)
  const Icon = kinds[item.type] ?? IconBell
  const label = !item.read_at ? 'Sin leer' : fresh ? 'Nueva' : ''
  const date = new Date(item.created_at)
  const recent = Date.now() - date.getTime() < 7 * 86400000
  return (
    <article className={n.notice} data-kind={item.type} data-fresh={!!label}>
      <div className={n.avatar} aria-hidden>
        {system ? <Icon size={23} /> : <>
          {name.slice(0, 1).toUpperCase()}
          {avatar && <MediaImage alt="" src={avatar} loading="lazy" onError={e => { e.currentTarget.hidden = true }} />}
          <span><Icon size={14} stroke={2.2} /></span>
        </>}
      </div>
      <div id={id} className={n.body}>
        <p><strong>{name}</strong> {description(item)}</p>
        {snippet && <p className={n.snippet}>{snippet}</p>}
        <div className={n.when}>
          <time dateTime={item.created_at} title={date.toLocaleString('es-ES')}>
            {recent ? activityAge(item.created_at) : printedDate(item.created_at)}
          </time>
          {label && <strong>{label}</strong>}
          {!item.read_at && <button className={n.read} disabled={busy} onClick={() => read(item)}>Marcar como leída</button>}
        </div>
      </div>
      {cover ? <Art src={cover} className={n.cover} /> : path && <IconChevronRight size={18} className={n.arrow} aria-hidden />}
      {path && <button className={n.open} aria-label="Abrir" aria-describedby={id} disabled={busy} onClick={() => read(item, path)} />}
    </article>
  )
}
export function Inbox() {
  const owner = useAccount().user.id
  const navigate = useNavigate()
  const tab = useCatalogTab()
  const { run, busy, error } = useAction(owner, 'notices')
  const query = useInfiniteQuery({
    queryKey: catalogKey('notices', owner),
    refetchOnMount: 'always',
    initialPageParam: null as Cursor | null,
    queryFn: ({ signal, pageParam, client }) => notices(owner, pageParam, signal, client),
    getNextPageParam: (page) => page.next,
  })
  const [highlighted, highlight] = useState(new Set<string>())
  const entered = useRef(false)
  // Marking the inbox read refetches the same infinite query. Do not expose
  // an enabled paging button until that write and its refresh have finished.
  useLayoutEffect(() => {
    if (entered.current || !query.isFetchedAfterMount || !query.data || query.isError) return
    entered.current = true
    if (!query.hasNextPage && !query.data.pages.some((page) => page.items.some((item) => !item.read_at)))
      return
    void run(async () => {
      // Capture IDs beyond page one before the server clears the global count.
      const ids = await allPages((a, b) =>
        getBackend()
          .from('notifications')
          .select('id')
          .eq('recipient_id', owner)
          .is('read_at', null)
          .order('id')
          .range(a, b),
      )
      if (!ids.length) return
      await assertOwner(owner)
      highlight(new Set(ids.map((row) => str(row.id))))
      await getBackend().rpc('mark_all_notifications_read').throwOnError()
      await navigator.clearAppBadge?.().catch(() => undefined)
    })
  }, [owner, query.data, query.isFetchedAfterMount, query.isError, query.hasNextPage, run])
  function read(item: Item, path?: string) {
    if (item.read_at) {
      if (path) void navigate(path)
      return
    }
    void run(
      async () => {
        await getBackend().rpc('mark_notification_read', { p_notification_id: item.id }).throwOnError()
      },
      () => {
        if (path) void navigate(path)
      },
    )
  }
  return (
    <div className={s.page}>
      <PageBar fallback={tab} />
      <div className={n.header}>
        <h1>Notificaciones</h1>
        <SettingsLink to="/ajustes/notificaciones" aria-label="Preferencias de avisos" title="Preferencias de avisos">
          <IconAdjustmentsHorizontal size={20} aria-hidden /> <span>Preferencias de avisos</span>
        </SettingsLink>
        {query.isFetchedAfterMount && !busy && query.data?.pages.some((page) => page.items.some((item) => !item.read_at)) && (
          <Button
            variant="outline"
            onClick={() =>
              void run(async () => {
                await getBackend().rpc('mark_all_notifications_read').throwOnError()
              })
            }
          >
            Marcar todas como leídas
          </Button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <Read query={query} shape="people">
        {(data) => {
          const list = [
            ...new Map(data.pages.flatMap((p) => p.items).map((item) => [item.id, item])).values(),
          ]
          return (
            <>
              {!list.length && <p>No hay notificaciones.</p>}
              {!!list.length && <div className={n.list}>
                <WindowList items={list} id={(item) => item.id} estimate={115}>
                  {(item) => (
                    <NoticeRow key={item.id} item={item} fresh={highlighted.has(item.id)} busy={busy}
                      path={destination(item, tab)} read={read} />
                  )}
                </WindowList>
              </div>}
              {query.isError && <p role="alert">No se pudo actualizar la bandeja.</p>}
              <LoadMore
                hasMore={query.hasNextPage}
                loading={query.isFetchingNextPage}
                blocked={busy || query.isFetching}
                failed={query.isFetchNextPageError}
                count={query.data?.pages.length ?? 0}
                onLoadMore={() => void query.fetchNextPage({ cancelRefetch: false })}
              />
            </>
          )
        }}
      </Read>
    </div>
  )
}
const keys = Object.keys(options) as (keyof Preferences)[]
function Editor({ owner, values }: { owner: string; values: Preferences }) {
  const { run, busy, error } = useAction(owner, 'settings')
  const { notify } = useAccount()
  const [changes, setChanges] = useState<Partial<Preferences>>({})
  const current = { ...values, ...changes }
  return (
    <form
      className={s.panel}
      onSubmit={(e) => {
        e.preventDefault()
        void run(
          async () => {
            await getBackend()
              .from('notification_preferences')
              .upsert(
                { user_id: owner, ...current, updated_at: new Date().toISOString() },
                { onConflict: 'user_id' },
              )
              .throwOnError()
            return 'Preferencias de notificaciones guardadas.'
          },
          () => setChanges({}),
        )
      }}
    >
      {keys.map((key) => (
        <label key={key} className={s.check}>
          <input
            type="checkbox"
            checked={current[key]}
            disabled={busy}
            onChange={(e) => setChanges({ ...changes, [key]: e.target.checked })}
          />
          {options[key]}
        </label>
      ))}
      {error && <p role="alert">{error}</p>}
      <div className={s.row}>
        <Button type="submit" disabled={busy || !Object.keys(changes).length}>
          Guardar preferencias
        </Button>
        <Button
          variant="outline"
          onClick={() => notify('Aviso de prueba de Corpus. Los avisos dentro de la aplicación funcionan.')}
        >
          Probar aviso interno
        </Button>
      </div>
    </form>
  )
}
export function NotificationSettings() {
  const owner = useAccount().user.id
  const prefs = useRead(
    'notification-settings',
    [owner],
    async (signal) => {
      const { data } = await getBackend()
        .from('notification_preferences')
        .select(keys.join(','))
        .eq('user_id', owner)
        .abortSignal(signal)
        .maybeSingle()
        .throwOnError()
      return Object.fromEntries(keys.map((key) => [key, object(data)[key] !== false])) as Preferences
    },
  )
  return (
    <div className={s.page}>
      <h1>Notificaciones</h1>
      <Link to="/actividad/notificaciones">Ver bandeja</Link>
      <PushSettings owner={owner} />
      <Read query={prefs}>{(values) => <Editor owner={owner} values={values} />}</Read>
    </div>
  )
}
