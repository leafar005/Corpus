import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import {
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconSend,
  IconHeart,
  IconHeartFilled,
  IconX,
  IconStarFilled,
  IconTrophy,
  IconDeviceGamepad2,
} from '@tabler/icons-react'
import { Art, useCatalogTab } from '../catalog/CatalogUI'
import { parseGame, statusLabels, str, httpUrl } from '../catalog/model'
import { statusIcons } from '../catalog/CoverMarks'
import { completionTypes, displayStatus, effectiveRating } from '../library/reviewModel'
import { uuid } from '../library/profileModel'
import { groupPreviewSize, nameOf, statusOfEvent, type Post } from './model'
import { like, publish } from './interactions'
import { useAction } from './sync'
import s from './story.module.css'

const verbs = {
  playing: 'está jugando a',
  beaten: 'ha terminado',
  completed: 'ha conseguido el platino de',
  abandoned: 'ha dejado',
  wishlist: 'ha añadido a su wishlist',
  to_play: 'tiene pendiente',
  on_hold: 'ha pausado',
}
function age(value: string) {
  const mins = Math.floor((Date.now() - Date.parse(value)) / 60000)
  if (!Number.isFinite(mins) || mins < 1) return 'Ahora'
  return (
    'Hace ' +
    (mins < 60
      ? mins + ' min'
      : mins < 1440
        ? Math.floor(mins / 60) + ' h'
        : Math.floor(mins / 1440) + (mins < 2880 ? ' día' : ' días'))
  )
}

type Props = {
  owner: string
  post: Post
  position: number
  total: number
  hidden: boolean
  failed: boolean
  paused: boolean
  toggle: () => void
  previous?: () => void
  next?: () => void
  previousPerson?: () => void
  nextPerson?: () => void
  close: () => void
}
export function StorySlide({
  owner,
  post,
  position,
  total,
  hidden,
  failed,
  paused,
  toggle,
  previous,
  next,
  previousPerson,
  nextPerson,
  close,
}: Props) {
  const first = post.items[0]!
  const tab = useCatalogTab()
  const name = nameOf(first.users ?? {})
  const avatar = httpUrl(first.users?.avatar_url)
  const games = post.items.slice(0, groupPreviewSize).map((item) => parseGame(item.games)).filter((game) => game !== null)
  const game = games[0]
  const group = post.items.length > 1
  const review = first.review
  const type = str(review?.completion_type)
  const code = displayStatus(statusOfEvent(first), type)
  const achievement = first.action_type === 'achievement'
  const Icon = achievement ? IconTrophy : code ? statusIcons[code] : IconDeviceGamepad2
  const label = achievement ? 'Logro desbloqueado' : code ? statusLabels[code] : 'Reseña'
  const title = str(first.metadata?.achievement_name) || str(first.metadata?.name)
  const score = review && effectiveRating(review)
  const postId = uuid.test(post.id) ? post.id : ''
  const reviewId = str(review?.id)
  const target = { postId, reviewId, status: str(review?.status) }
  const link = postId ? tab + '/post/' + postId : uuid.test(reviewId) ? tab + '/resena/' + reviewId : ''
  const advance = next ?? close
  const [held, setHeld] = useState(false)
  const [restart, setRestart] = useState(0)
  const [typing, setTyping] = useState(false)
  const [message, setMessage] = useState('')
  const [sent, setSent] = useState(false)
  const press = useRef({ x: 0, y: 0, time: 0, swiped: false })
  const pull = useRef<{ x: number; y: number } | null>(null)
  const { run, busy, error } = useAction(owner, 'threads')
  const liked = !!first.stats?.liked_by_me
  const Like = liked ? IconHeartFilled : IconHeart
  const Play = paused ? IconPlayerPlayFilled : IconPlayerPauseFilled
  const stopped = hidden || paused || held || typing || !!message || busy || !!error

  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowRight') advance()
      else if (e.key === 'ArrowLeft') {
        if (previous) previous()
        else setRestart((value) => value + 1)
      }
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [advance, previous])
  function side(back: boolean) {
    return (
      <button
        type="button"
        className={s.side}
        data-back={back}
        aria-label={back ? 'Anterior' : next ? 'Siguiente' : 'Terminar'}
        onPointerDown={(e) => {
          press.current = { x: e.clientX, y: e.clientY, time: e.timeStamp, swiped: false }
          e.currentTarget.setPointerCapture(e.pointerId)
          setHeld(true)
        }}
        onPointerUp={(e) => {
          setHeld(false)
          const dx = e.clientX - press.current.x
          const dy = e.clientY - press.current.y
          if (Math.max(Math.abs(dx), Math.abs(dy)) <= 48) return
          // Touch swipes do not always generate a click, even with pointer capture.
          press.current.swiped = true
          if (Math.abs(dy) >= Math.abs(dx)) return
          // A single profile has no adjacent friends. Swipe through its own slides.
          if (dx < 0) (nextPerson ?? advance)()
          else if (previousPerson) previousPerson()
          else if (!nextPerson && previous) previous()
          else setRestart((value) => value + 1)
        }}
        onPointerCancel={() => setHeld(false)}
        onLostPointerCapture={() => setHeld(false)}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          setHeld(false)
          if (e.detail && (press.current.swiped || e.timeStamp - press.current.time > 330)) return
          if (!back) advance()
          else if (previous) previous()
          else setRestart((value) => value + 1)
        }}
      />
    )
  }
  return (
    <div className={s.viewer} data-paused={stopped}>
      {game?.cover && <img className={s.backdrop} src={game.cover} alt="" />}
      <div className={s.bar}>
        <div className={s.segments} aria-label={'Historia ' + (position + 1) + ' de ' + total} role="img">
          {Array.from({ length: total }, (_, i) => (
            <span key={i}>
              <i
                key={restart}
                data-phase={i === position ? 'active' : i < position ? 'done' : 'waiting'}
                onAnimationEnd={i === position ? advance : undefined}
              />
            </span>
          ))}
        </div>
        <Link to={tab + '/' + first.user_id} className={s.author} onClick={close}>
          {avatar ? <img src={avatar} alt="" /> : <b>{name.charAt(0)}</b>}
          <span>
            {name}
            <time dateTime={first.created_at}>{age(first.created_at)}</time>
          </span>
        </Link>
        <button type="button" aria-label={paused ? 'Reanudar' : 'Pausar'} onClick={toggle}>
          <Play size={19} />
        </button>
        <button type="button" aria-label="Cerrar" onClick={close}>
          <IconX size={25} />
        </button>
      </div>
      <div
        className={s.stage}
        onTouchStart={(e) => {
          const point = e.touches[0]
          pull.current = point && e.touches.length === 1 && e.currentTarget.scrollTop <= 0
            ? { x: point.clientX, y: point.clientY }
            : null
        }}
        onTouchCancel={() => { pull.current = null }}
        onTouchEnd={(e) => {
          const start = pull.current
          const end = e.changedTouches[0]
          pull.current = null
          if (!start || !end || e.currentTarget.scrollTop > 0) return
          const dy = end.clientY - start.y
          if (dy > 90 && dy > Math.abs(end.clientX - start.x) * 1.5) close()
        }}
      >
        {side(true)}
        {side(false)}
        <div className={s.scene}>
          <div className={s.covers} data-group={group} data-many={games.length > 3}>
            {games.map((g) => (
              <Link key={g.id} to={tab + '/' + g.id} aria-label={'Abrir ficha de ' + g.title} onClick={close}>
                <Art src={g.cover} lazy={false} />
              </Link>
            ))}
            {!games.length && <Icon size={74} />}
          </div>
          {group ? (
            <h2>
              {label} · {post.items.length} juegos
            </h2>
          ) : (
            <h2>
              <strong>{name}</strong>{' '}
              {achievement ? 'ha desbloqueado' : code ? verbs[code] : 'ha publicado una reseña'}{' '}
              {achievement && title ? (
                <em>{title}</em>
              ) : (
                game && (
                  <Link onClick={close} to={tab + '/' + game.id}>
                    {game.title}
                  </Link>
                )
              )}
            </h2>
          )}
          <div className={s.meta}>
            {!group && (
              <span>
                <Icon size={17} />
                {label}
              </span>
            )}
            {!group && type && !['none', '100_percent', 'on_hold'].includes(type) && (
              <span>{completionTypes[type] || type}</span>
            )}
            {!group && Number(review?.play_time_hours) > 0 && (
              <span>{Number(review?.play_time_hours)} h</span>
            )}
            {!group && !!review?.is_replay && <span>Rejugada {Number(review.replay_number) || ''}</span>}
            {!group && score != null && (
              <span>
                <IconStarFilled size={17} />
                {score}/10
              </span>
            )}
          </div>
          {!group && str(review?.comment) && <p className={s.quote}>{str(review?.comment)}</p>}
          {link && (
            <Link className={s.thread} to={link} onClick={close}>
              {group ? 'Ver grupo' : 'Ver publicación'}
            </Link>
          )}
        </div>
      </div>
      <div className={s.bottom}>
        {failed && <p role="alert">No se pudo guardar una vista.</p>}
        {error && <p role="alert">{error}</p>}
        {sent && <p role="status">Comentario publicado</p>}
        {link && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!message.trim()) return
              void run(
                () => publish(owner, target, message, null, null, null),
                () => {
                  setSent(true)
                  setMessage('')
                },
              )
            }}
          >
            <button
              type="button"
              aria-label="Me gusta"
              aria-pressed={liked}
              disabled={busy}
              onClick={() => void run(() => like(owner, target, liked))}
            >
              <Like size={23} />
              {first.stats?.likes_count ?? 0}
            </button>
            <input
              aria-label="Comentario"
              maxLength={500}
              placeholder="Comentar…"
              value={message}
              readOnly={busy}
              onFocus={() => setTyping(true)}
              onBlur={() => setTyping(false)}
              onChange={(e) => {
                setSent(false)
                setMessage(e.target.value)
              }}
            />
            <button type="submit" aria-label="Publicar comentario" disabled={!message.trim() || busy}>
              <IconSend size={23} />
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
