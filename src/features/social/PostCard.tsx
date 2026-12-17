import { Gallery } from '../../ui/Gallery'
import { ReviewToolbar } from '../library/ReviewToolbar'
import { Link } from 'react-router'
import { IconMessageCircle } from '@tabler/icons-react'
import { printedDate, useCatalogTab } from '../catalog/CatalogUI'
import { parseGame, statusLabels, str, httpUrl } from '../catalog/model'
import { ReviewSummary } from '../library/ReviewSummary'
import { localDay, reviewStatus } from '../library/reviewModel'
import { Person } from './Friends'
import { Like } from './Thread'
import { groupPreviewSize, statusOfEvent, type Post } from './model'
import s from './social.module.css'

export function PostCard({ post, owner, detail = false }: { post: Post; owner: string; detail?: boolean }) {
  const tab = useCatalogTab()
  const first = post.items[0]!
  const grouped = post.items.length > 1
  const path = tab + '/post/' + post.id
  const visible = detail ? post.items : post.items.slice(0, groupPreviewSize)
  return (
    <article className={s.panel + ' ' + s.post} data-detail={detail}>
      <div className={s.row}>
        <Person person={first.users ?? {}} id={first.user_id} />
        <time dateTime={first.created_at}>{printedDate(localDay(first.created_at))}</time>
      </div>
      {grouped && (
        <h2>
          {statusLabels[statusOfEvent(first)] || 'Actividad'} · {post.items.length} juegos
        </h2>
      )}
      {visible.map((event) => {
        const game = parseGame(event.games)
        const review = event.review
        const achievement = event.action_type === 'achievement'
        return (
          <div key={event.id} className={s.stack}>
            {detail && grouped && review && <ReviewToolbar owner={owner} review={review} groupItem />}
            <div className={s.game}>
              {game?.cover && (
                <Link
                  to={tab + '/' + game.id}
                  aria-label={'Abrir ficha de ' + game.title}
                  className={s.cover}
                >
                  <img loading="lazy" src={game.cover} alt="" />
                </Link>
              )}
              <div className={s.stack}>
                {!grouped && (
                  <strong className={s.status}>
                    {achievement
                      ? 'Logro desbloqueado'
                      : (review && reviewStatus(review)) || statusLabels[statusOfEvent(event)] || 'Reseña'}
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
                  <>
                    <ReviewSummary review={review} detail={detail} />
                    {!detail && post.id.startsWith('activity/') && (
                      <Link to={tab + '/resena/' + review.id}>Ver reseña</Link>
                    )}
                  </>
                )}
              </div>
            </div>
            {str(review?.comment) && <p className={s.text}>{str(review?.comment)}</p>}
            {Array.isArray(review?.image_urls) && (
              <div className={s.photos}>
                <Gallery
                  urls={review.image_urls.map(httpUrl).filter(Boolean)}
                  photo={s.photo}
                  title="Foto de la reseña"
                />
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
      {visible.length < post.items.length && <Link to={path}>Ver los {post.items.length} juegos</Link>}
      {!detail && !post.id.startsWith('activity/') && (
        <>
          <Link className={s.threadLink} to={path} tabIndex={-1} aria-label="Abrir publicación" />
          <div className={s.row + ' ' + s.reactions}>
            <Like owner={owner} target={{ postId: post.id }} stats={first.stats} />
            <Link className={s.commentLink} to={path} state={{ compose: !grouped }}>
              <IconMessageCircle size={20} aria-hidden /> {grouped ? 'Ver grupo' : 'Comentarios'} ·{' '}
              {first.stats?.comments_count ?? 0}
            </Link>
          </div>
        </>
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
