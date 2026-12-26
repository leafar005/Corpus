import { PageBar } from '../../ui/BackButton'
import { PushSettings } from '../../platform/PushSettings'
import { WindowList } from './WindowList'
import { useLayoutEffect, useRef, useState } from 'react'
import { allPages, assertOwner } from '../library/data'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { getBackend } from '../../data/backend'
import { Button } from '../../ui/Primitives'
import { useAccount } from '../account/AccountLayout'
import { Read, useRead, printedDate, useCatalogTab } from '../catalog/CatalogUI'
import { catalogKey } from '../catalog/api'
import { str, object, httpUrl, type Row } from '../catalog/model'
import { destination, nameOf, before, pageOf } from './model'
import { useAction } from './sync'
import { options, type Preferences, type Notice, type Cursor } from './tables'
import s from './social.module.css'

type Item = Notice & { users: Row | null }
async function notices(owner: string, cursor: Cursor | null, signal: AbortSignal) {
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
  return pageOf(data as unknown as Item[], 30)
}
function description(item: Item) {
  const meta = object(item.metadata)
  const what =
    Number(meta.games_count) > 1
      ? 'tu publicación de ' + meta.games_count + ' juegos'
      : str(meta.game_title)
        ? 'tu publicación de ' + str(meta.game_title)
        : 'tu publicación'
  switch (item.type) {
    case 'like':
      return 'le ha dado a Me gusta en ' + what
    case 'comment':
      return 'ha comentado en ' + what
    case 'reply':
      return 'ha respondido a tu comentario'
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
      return 'ya disponible' + (str(meta.game_title) ? ': ' + str(meta.game_title) : '')
    default:
      return !item.users && str(meta.game_title)
        ? 'novedad sobre ' + str(meta.game_title)
        : 'ha compartido una novedad'
  }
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
    queryFn: ({ signal, pageParam }) => notices(owner, pageParam, signal),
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
      <h1>Notificaciones</h1>
      <div className={s.row}>
        <Link to="/ajustes/notificaciones">Preferencias de avisos</Link>
        {query.data?.pages.some((page) => page.items.some((item) => !item.read_at)) && (
          <Button
            variant="outline"
            disabled={busy}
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
              <WindowList items={list} id={(item) => item.id} estimate={195}>
                {(item) => {
                  const isSystem =
                    item.type === 'new_bundle' ||
                    item.type === 'bundle_expiring' ||
                    item.type === 'wishlist_release' ||
                    item.type === 'game_release' ||
                    (!item.users && Boolean(item.metadata?.game_id || item.metadata?.bundle_title))
                  const name = isSystem && !item.users ? 'Corpus' : nameOf(item.users ?? {})
                  const fresh = highlighted.has(item.id)
                  const path = destination(item, tab)
                  const avatar = httpUrl(item.users?.avatar_url)
                  return (
                    <article className={s.panel} key={item.id} data-linked={fresh || !item.read_at}>
                      <div className={s.row}>
                        {avatar && <img className={s.avatar} alt="" src={avatar} />}
                        <time dateTime={item.created_at}>{printedDate(item.created_at)}</time>
                        {!item.read_at ? <strong>Sin leer</strong> : fresh && <strong>Nueva</strong>}
                      </div>
                      <p>
                        <strong>{name}</strong> {description(item)}.
                      </p>
                      {str(item.metadata?.comment_snippet) && (
                        <p className={s.text}>{str(item.metadata?.comment_snippet)}</p>
                      )}
                      <div className={s.row}>
                        {path && (
                          <Button disabled={busy} onClick={() => read(item, path)}>
                            Abrir
                          </Button>
                        )}
                        {!item.read_at && (
                          <Button disabled={busy} variant="ghost" onClick={() => read(item)}>
                            Marcar como leída
                          </Button>
                        )}
                      </div>
                    </article>
                  )
                }}
              </WindowList>
              {query.isError && <p role="alert">No se pudo actualizar la bandeja.</p>}
              {query.hasNextPage && (
                <Button
                  disabled={busy || query.isFetching}
                  variant="outline"
                  onClick={() => void query.fetchNextPage()}
                >
                  Mostrar más avisos
                </Button>
              )}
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
