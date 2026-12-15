import { Link } from 'react-router'
import { IconClockHour4, IconStarFilled, IconMessageCircle } from '@tabler/icons-react'
import { printedDate, useCatalogTab } from '../catalog/CatalogUI'
import { parseGame, statusLabels, str, httpUrl } from '../catalog/model'
import { effectiveRating } from '../library/reviewModel'
import { Person } from './Friends'
import { Like } from './Thread'
import { statusOfEvent, type Post } from './model'
import s from './social.module.css'

export function PostCard({ post, owner, detail = false }: { post: Post; owner: string; detail?: boolean }) {
  const tab = useCatalogTab()
  const first = post.items[0]!
  const grouped = post.items.length > 1
  const path = tab + '/post/' + post.id
  return (
    <article className={s.panel + ' ' + s.post} data-detail={detail}>
      <div className={s.row}>
        <Person person={first.users ?? {}} id={first.user_id} />
        <time dateTime={first.created_at}>{printedDate(first.created_at)}</time>
      </div>
      {grouped && (
        <h2>
          {statusLabels[statusOfEvent(first)] || 'Actividad'} · {post.items.length} juegos
        </h2>
      )}
      {post.items.map((event) => {
        const game = parseGame(event.games)
        const review = event.review
        const score = review && effectiveRating(review)
        const achievement = event.action_type === 'achievement'
        return (
          <div key={event.id} className={s.stack}>
            <div className={s.game}>
              {game?.cover && (
                <Link to={tab + '/' + game.id} aria-label={'Abrir ficha de ' + game.title} className={s.cover}>
                  <img loading="lazy" src={game.cover} alt="" />
                </Link>
              )}
              <div className={s.stack}>
                {!grouped && (
                  <strong className={s.status}>
                    {achievement ? 'Logro desbloqueado' : statusLabels[statusOfEvent(event)] || 'Reseña'}
                  </strong>
                )}
                {game ? (
                  <Link className={s.title} to={tab + '/' + game.id}>
                    {game.title}
                  </Link>
                ) : (
                  <strong>
                    {str(event.metadata?.achievement_name) || str(event.metadata?.name) || 'Publicación'}
                  </strong>
                )}
                {review && (
                  <div className={s.row}>
                    {score != null && (
                      <strong className={s.rating}>
                        <IconStarFilled size={16} aria-hidden />{' '}
                        {score.toLocaleString('es-ES', { maximumFractionDigits: 2 })}/10
                      </strong>
                    )}
                    {review.play_time_hours != null && (
                      <span>
                        <IconClockHour4 size={17} aria-hidden /> {String(review.play_time_hours)} h
                      </span>
                    )}
                    {str(review.platform) && <small>{str(review.platform)}</small>}
                    <Link to={tab + '/resena/' + review.id}>Ver reseña</Link>
                    {detail && event.user_id === owner && game && game.id > 0 && (
                      <Link to={tab + '/' + game.id + '?editar=' + review.id}>Editar reseña</Link>
                    )}
                  </div>
                )}
              </div>
            </div>
            {str(review?.comment) && <p className={s.text}>{str(review?.comment)}</p>}
            {Array.isArray(review?.image_urls) && (
              <div className={s.photos}>
                {review.image_urls
                  .map(httpUrl)
                  .filter(Boolean)
                  .map((url) => (
                    <a key={url} href={url} target="_blank" rel="noreferrer">
                      <img loading="lazy" src={url} className={s.photo} alt="Foto de la reseña" />
                    </a>
                  ))}
              </div>
            )}
            {!!event.partners?.length && (
              <div className={s.row}>
                En compañía de{' '}
                {event.partners.map((p) => (
                  <Person key={str(p.id)} person={p} id={str(p.id)} />
                ))}
              </div>
            )}
          </div>
        )
      })}
      {!detail && !post.id.startsWith('activity/') && (
        <div className={s.row + ' ' + s.reactions}>
          <Like owner={owner} target={{ postId: post.id }} stats={first.stats} />
          <Link className={s.threadLink} to={path}>
            <IconMessageCircle size={20} aria-hidden /> {grouped ? 'Ver grupo' : 'Comentarios'} ·{' '}
            {first.stats?.comments_count ?? 0}
          </Link>
        </div>
      )}
      {post.previous
        .filter((id) => !id.startsWith('activity/'))
        .map((id, i) => (
          <Link key={id} to={tab + '/post/' + id}>
            Publicación anterior{post.previous.length > 1 ? ' ' + (i + 1) : ''}
          </Link>
        ))}
    </article>
  )
}
