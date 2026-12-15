import { WindowList } from './WindowList'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { IconBell, IconUsers, IconRefresh } from '@tabler/icons-react'
import { getBackend } from '../../data/backend'
import { Button } from '../../ui/Primitives'
import { useAccount } from '../account/AccountLayout'
import { PrivateEntry } from '../account/AccountPages'
import { Read, useRead } from '../catalog/CatalogUI'
import { catalogKey } from '../catalog/api'
import { assertOwner } from '../library/data'
import { uuid } from '../library/profileModel'
import { activityPage, postById } from './activity'
import { groupPosts } from './model'
import { useCounts } from './sync'
import { Thread } from './Thread'
import { PostCard } from './PostCard'
import { Stories } from './Stories'
import type { Cursor } from './tables'
import s from './social.module.css'

function Timeline({ owner }: { owner: string }) {
  const { activity, notices, requests } = useCounts(owner)
  const client = useQueryClient()
  const [failed, setFailed] = useState(false)
  const feed = useInfiniteQuery({
    queryKey: catalogKey('activity', owner),
    initialPageParam: null as Cursor | null,
    queryFn: ({ signal, pageParam }) => activityPage(pageParam, signal),
    getNextPageParam: (page) => page.next,
  })
  const posts = useMemo(() => groupPosts(feed.data?.pages.flatMap((page) => page.items) ?? []), [feed.data])
  const loaded = feed.isSuccess && !feed.isFetching
  useEffect(() => {
    if (!activity || !loaded || document.hidden) return
    let active = true
    const timer = setTimeout(() => {
      void assertOwner(owner)
        .then(async () => {
          if (!active || document.hidden) return
          await getBackend().rpc('mark_activity_read').throwOnError()
          setFailed(false)
          await client.invalidateQueries({ queryKey: catalogKey('activity-count', owner) })
        })
        .catch(() => {
          if (active) setFailed(true)
        })
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [owner, client, activity, loaded, feed.dataUpdatedAt])
  return (
    <div className={s.page}>
      <div className={s.row}>
        <h1>Actividad</h1>
        <Button variant="outline" disabled={feed.isFetching} onClick={() => void feed.refetch()}>
          <IconRefresh size={18} aria-hidden /> Actualizar
        </Button>
      </div>
      <nav className={s.row} aria-label="Comunidad">
        <Link to="/actividad/amigos">
          <IconUsers size={20} aria-hidden /> Amigos{requests ? ' · ' + requests : ''}
        </Link>
        <Link to="/actividad/notificaciones">
          <IconBell size={20} aria-hidden /> Notificaciones{notices ? ' · ' + notices : ''}
        </Link>
      </nav>
      {failed && <p role="alert">No se pudo marcar la actividad como leída.</p>}
      <Stories owner={owner} />
      <section className={s.stack}>
        <h2>Última actividad</h2>
        <Read query={feed}>
          {() => (
            <>
              {!posts.length && (
                <p>
                  Todavía no hay actividad. <Link to="/actividad/amigos">Buscar amigos</Link>
                </p>
              )}
              <WindowList items={posts} id={(post) => post.id} estimate={310}>
                {(post) => <PostCard owner={owner} key={post.id} post={post} />}
              </WindowList>
              {feed.isError && <p role="alert">No se pudo actualizar la actividad.</p>}
              {feed.hasNextPage && (
                <Button disabled={feed.isFetching} variant="outline" onClick={() => void feed.fetchNextPage()}>
                  Mostrar más actividad
                </Button>
              )}
            </>
          )}
        </Read>
      </section>
    </div>
  )
}
export function Feed() {
  const { user } = useAccount()
  return user ? <Timeline owner={user.id} /> : <PrivateEntry />
}
export function PostPage() {
  const { user } = useAccount()
  const { postId = '' } = useParams()
  const query = useRead('post', [postId], (signal) => postById(postId, signal), !!user && uuid.test(postId))
  if (!user) return <PrivateEntry />
  if (!uuid.test(postId)) return <h1>Publicación no disponible</h1>
  return (
    <div className={s.page}>
      <Link to="/actividad">Actividad</Link>
      <Read query={query}>
        {(post) =>
          post ? (
            <>
              <h1>Publicación</h1>
              <PostCard post={post} detail owner={user.id} />
              <Thread key={postId} owner={user.id} target={{ postId }} />
            </>
          ) : (
            <h1>Publicación no disponible</h1>
          )
        }
      </Read>
    </div>
  )
}
