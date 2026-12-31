import { Gallery } from '../../ui/Gallery'
import { WindowList } from './WindowList'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { CoverLink } from '../../ui/CoverLink'
import { useQuery } from '@tanstack/react-query'
import {
  IconArrowBackUp,
  IconTrash,
  IconMessageCircle,
  IconHeart,
  IconHeartFilled,
} from '@tabler/icons-react'
import { getBackend } from '../../data/backend'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { Read, useCatalogTab, useRead } from '../catalog/CatalogUI'
import { catalogKey } from '../catalog/api'
import { httpUrl, object, parseGame, str, type Game, type Row } from '../catalog/model'
import { allPages } from '../library/data'
import { uuid } from '../library/profileModel'
import { splitMentions, threaded } from './model'
import { statsFor } from './activity'
import { useAction } from './sync'
import { AuthorHeader } from './AuthorHeader'
import { Composer, type Reply } from './Composer'
import { matchesPostStatus, like, removeComment, type Target } from './interactions'
import type { Stats } from './tables'
import s from './social.module.css'

export function Like({ owner, target, stats, compact }: { owner: string; target: Target; stats?: Stats; compact?: boolean }) {
  const { run, error, busy } = useAction(owner, 'threads')
  const liked = !!stats?.liked_by_me
  const Heart = liked ? IconHeartFilled : IconHeart
  return (
    <>
      <Button
        disabled={busy}
        variant="ghost"
        aria-pressed={liked}
        onClick={() => void run(() => like(owner, target, liked))}
      >
        <Heart size={20} aria-hidden /> <span className={compact ? 'srOnly' : undefined}>Me gusta · </span>{stats?.likes_count ?? 0}
      </Button>
      {error && <span role="alert">{error}</span>}
    </>
  )
}
function Comments({
  list,
  author,
  owner,
  postId,
  answer,
}: {
  list: Row[]
  author: string
  owner: string
  postId: string
  answer: (reply: Reply) => void
}) {
  const { run, busy, error } = useAction(owner, 'threads')
  const [confirm, setConfirm] = useState('')
  const tab = useCatalogTab()
  const [params] = useSearchParams()
  const id = params.get('comentario') ?? ''
  const hasTarget = uuid.test(id) && list.some((c) => c.id === id)
  const focusLinked = useCallback((target: HTMLElement | null) => {
    if (!target) return
    const frame = requestAnimationFrame(() => {
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'center' })
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <>
      {id && !hasTarget && <p role="status">Este comentario ya no está disponible.</p>}
      <WindowList items={threaded(list)} id={(row) => str(row.comment.id)} focusId={id} estimate={200}>
        {({ comment: c, depth, replyTo }) => {
          const person = object(c.users)
          const game = parseGame(c.attached_game)
          const url = httpUrl(c.image_url)
          const key = str(c.id)
          return (
            <article
              ref={hasTarget && key === id ? focusLinked : undefined}
              id={'comment-' + key}
              tabIndex={-1}
              data-linked={key === id}
              key={key}
              className={s.comment}
              data-reply={depth > 0}
              style={depth > 0 ? { marginInlineStart: `calc(${Math.min(3, depth)} * var(--reply-indent))` } : undefined}
            >
              <AuthorHeader
                id={str(c.user_id)}
                person={person}
                created={str(c.created_at)}
                isAuthor={!!author && c.user_id === author}
                compact
                actions={
                  <>
                    <button
                      type="button"
                      className={s.iconAction}
                      aria-label="Responder"
                      title="Responder"
                      onClick={() => answer({ id: key, username: str(person.username) })}
                    >
                      <IconArrowBackUp size={18} aria-hidden />
                    </button>
                    {c.user_id === owner && (
                      <button
                        type="button"
                        className={s.iconAction}
                        data-danger=""
                        aria-label="Borrar comentario"
                        title="Borrar comentario"
                        onClick={() => setConfirm(key)}
                      >
                        <IconTrash size={18} aria-hidden />
                      </button>
                    )}
                  </>
                }
              />
              {replyTo && <small className={s.replyTo}>En respuesta a @{replyTo}</small>}
              {str(c.content) && (
                <p className={s.text}>
                  {splitMentions(str(c.content)).map((part, i) =>
                    part.mention ? <strong key={i}>{part.text}</strong> : part.text,
                  )}
                </p>
              )}
              {game && (
                <CoverLink cover={game.cover} className={s.quoted} to={tab + '/' + game.id}>
                  {game.cover && <img alt="" src={game.cover} />}Juego citado · {game.title}
                </CoverLink>
              )}
              {url && <Gallery urls={[url]} photo={s.photo} title="Foto del comentario" />}
            </article>
          )
        }}
      </WindowList>
      {confirm && (
        <Dialog title="¿Borrar comentario?" onCancel={() => setConfirm('')}>
          <p>También se borrarán las respuestas de este hilo.</p>
          <div className={s.row}>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() =>
                void run(
                  () => removeComment(owner, postId, confirm),
                  () => setConfirm(''),
                )
              }
            >
              Borrar
            </Button>
            <Button variant="outline" onClick={() => setConfirm('')}>
              Cancelar
            </Button>
          </div>
          {error && <p role="alert">{error}</p>}
        </Dialog>
      )}
    </>
  )
}
export function Thread({ owner, author, target, suggested }: { owner: string; author: string; target: Target; suggested?: Game[] }) {
  const { postId } = target
  const [reply, setReply] = useState<Reply>()
  const input = useRef<HTMLTextAreaElement>(null)
  // These two tables aren't part of the Realtime publication. Poll only the open thread.
  const query = useQuery({
    queryKey: catalogKey('comments', postId),
    refetchInterval: 20000,
    refetchOnMount: 'always',
    enabled: !!postId,
    queryFn: async ({ signal }) => {
      const [stats, items] = await Promise.all([
        statsFor([postId], signal),
        allPages((a, b) =>
          getBackend()
            .from('review_comments')
            .select(
              'id,user_id,post_id,content,image_url,attached_game,parent_comment_id,created_at,users(id,username,display_name,avatar_url)',
            )
            .eq('post_id', postId)
            .order('created_at')
            .order('id')
            .range(a, b)
            .abortSignal(signal),
        ),
      ])
      return { stats: stats.get(postId), items }
    },
  })
  const location = useLocation()
  const ready = !!query.data || !postId
  useEffect(() => {
    if (ready && location.state?.compose && !location.search) input.current?.focus()
  }, [ready, location])
  const body = (list: Row[], stats?: Stats) => (
    <>
      <div className={s.row}>
        <h2>
          <IconMessageCircle size={21} aria-hidden /> Comentarios · {list.length}
        </h2>
        <Like target={target} stats={stats} owner={owner} />
      </div>
      <Comments
        list={list}
        author={author}
        postId={postId}
        owner={owner}
        answer={(value) => {
          setReply(value)
          input.current?.focus()
        }}
      />
      <Composer
        input={input}
        target={target}
        owner={owner}
        suggested={suggested}
        reply={reply && list.some((c) => c.id === reply.id) ? reply : undefined}
        cancel={() => setReply(undefined)}
      />
    </>
  )
  return (
    <section className={s.panel + ' ' + s.thread}>
      {postId ? (
        <Read query={query} shape="people">
          {({ stats, items }) => body(items, stats)}
        </Read>
      ) : (
        body([])
      )}
    </section>
  )
}
export function ReviewThread({
  owner,
  author,
  reviewId,
  status,
}: {
  owner: string
  author: string
  reviewId: string
  status: string
}) {
  const current = useRead('review-post', [reviewId, status], async (signal) => {
    const { data } = await getBackend()
      .rpc('current_post_for_review', { p_review_id: reviewId })
      .abortSignal(signal)
      .throwOnError()
    if (data && !(await matchesPostStatus(data, status, signal))) return null
    return data || ''
  })
  return (
    <Read query={current}>
      {(postId) =>
        postId === null ? (
          <p role="status">
            No se puede identificar el hilo de este estado.{' '}
            <Link to="/actividad">Ver las publicaciones por separado</Link>
          </p>
        ) : (
          <Thread key={reviewId + postId} owner={owner} author={author} target={{ reviewId, postId, status }} />
        )
      }
    </Read>
  )
}
