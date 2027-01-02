import { ReviewToolbar } from '../library/ReviewToolbar'
import { FeedSkeleton } from './FeedSkeleton'
import { PullRefresh } from './PullRefresh'
import { WindowList } from './WindowList'
import { useEffect, useMemo, useState } from 'react'
import { Link, useMatch, useParams } from 'react-router'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { IconBell, IconUsers } from '@tabler/icons-react'
import { getBackend } from '../../data/backend'
import { LoadMore } from '../../ui/LoadMore'
import { useAccount } from '../account/AccountLayout'
import { Read, useRead } from '../catalog/CatalogUI'
import { catalogKey } from '../catalog/api'
import { parseGame } from '../catalog/model'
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
  const covered = !useMatch('/actividad')
  const { activity, notices, requests } = useCounts(owner)
  const client = useQueryClient()
  const [failed, setFailed] = useState(false)
  const feed = useInfiniteQuery({
    enabled: !covered,
    queryKey: catalogKey('activity', owner),
    initialPageParam: null as Cursor | null,
    queryFn: ({ signal, pageParam }) => activityPage(pageParam, signal, client),
    getNextPageParam: (page) => page.next,
  })
  const posts = useMemo(() => groupPosts(feed.data?.pages.flatMap((page) => page.items) ?? []), [feed.data])
  const loaded = !covered && feed.isSuccess && !feed.isFetching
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
      {!covered && <PullRefresh />}
      <div className={s.top}>
        <h1>Actividad</h1>
        <nav className={s.row} aria-label="Comunidad">
          <Link
            to="/actividad/amigos"
            title="Amigos"
            aria-label={requests ? 'Amigos · ' + requests : 'Amigos'}
          >
            <IconUsers size={20} aria-hidden /> <span>Amigos</span>
            {requests ? ' · ' + requests : ''}
          </Link>
          <Link
            to="/actividad/notificaciones"
            title="Notificaciones"
            aria-label={notices ? 'Notificaciones · ' + notices : 'Notificaciones'}
          >
            <IconBell size={20} aria-hidden /> <span>Notificaciones</span>
            {notices ? ' · ' + notices : ''}
          </Link>
        </nav>
      </div>
      {failed && <p role="alert">No se pudo marcar la actividad como leída.</p>}
      <Stories owner={owner} />
      <section className={s.stack}>
        <h2>Última actividad</h2>
        <Read query={feed} pending={<FeedSkeleton />}>
          {() => (
            <>
              {!posts.length && (
                <p>
                  Todavía no hay actividad. <Link to="/actividad/amigos">Buscar amigos</Link>
                </p>
              )}
              <WindowList items={posts} id={(post) => post.id} estimate={310} paused={covered}>
                {(post) => <PostCard owner={owner} key={post.id} post={post} />}
              </WindowList>
              {feed.isError && <p role="alert">No se pudo actualizar la actividad.</p>}
              <LoadMore
                hasMore={feed.hasNextPage}
                loading={feed.isFetchingNextPage}
                blocked={covered || feed.isFetching}
                failed={feed.isFetchNextPageError}
                count={feed.data?.pages.length ?? 0}
                onLoadMore={() => void feed.fetchNextPage({ cancelRefetch: false })}
              />
            </>
          )}
        </Read>
      </section>
    </div>
  )
}
export function Feed() {
  const { user } = useAccount()
  return <Timeline owner={user.id} />
}
export function PostPage() {
  const { user } = useAccount()
  const client = useQueryClient()
  const { postId = '' } = useParams()
  const query = useRead('post', [postId], (signal) => postById(postId, signal, client), uuid.test(postId))
  if (!uuid.test(postId))
    return (
      <>
        <ReviewToolbar />
        <h1>Publicación no disponible</h1>
      </>
    )
  return (
    <div className={s.page + ' ' + s.reader}>
      <ReviewToolbar
        owner={user.id}
        caption={query.data?.items.length === 1 ? parseGame(query.data.items[0]?.games)?.title : 'Actividad'}
        review={query.data?.items.length === 1 ? query.data.items[0]?.review : undefined}
      />
      <Read query={query} pending={<FeedSkeleton detail />}>
        {(post) =>
          post ? (
            <>
              <h1 className={s.hidden}>Publicación</h1>
              <PostCard post={post} detail owner={user.id} />
              <Thread
                key={postId}
                owner={user.id}
                author={post.items[0]?.user_id ?? ''}
                target={{ postId }}
                suggested={[
                  ...new Map(
                    post.items
                      .map((it) => parseGame(it.games))
                      .filter((g): g is NonNullable<typeof g> => g !== null)
                      .map((g) => [g.id, g]),
                  ).values(),
                ]}
              />
            </>
          ) : (
            <h1>Publicación no disponible</h1>
          )
        }
      </Read>
    </div>
  )
}
