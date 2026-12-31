import { ReviewToolbar } from '../library/ReviewToolbar'
import { Link } from 'react-router'
import { CoverLink } from '../../ui/CoverLink'
import { IconMessageCircle, IconTrophy, IconDeviceGamepad2 } from '@tabler/icons-react'
import { printedDate, useCatalogTab } from '../catalog/CatalogUI'
import { parseGame, statusLabels, str } from '../catalog/model'
import { ReviewBody } from '../library/ReviewSummary'
import { statusIcons } from '../catalog/CoverMarks'
import { displayStatus, localDay } from '../library/reviewModel'
import { Person } from './Friends'
import { Like } from './Thread'
import { activityAge, verbs, groupPreviewSize, statusOfEvent, type Post } from './model'
import s from './social.module.css'

function ActivityHeader({ post }: { post: Post }) {
  const tab = useCatalogTab()
  const first = post.items[0]!
  const game = parseGame(first.games)
  const code = displayStatus(statusOfEvent(first), first.review?.completion_type)
  const award = first.action_type === 'achievement'
  const Icon = award ? IconTrophy : code ? statusIcons[code] : IconDeviceGamepad2
  const verb = award ? 'ha desbloqueado un logro' : code ? verbs[code] : 'ha reseñado'
  const count = post.items.length
  return (
    <header className={s.activityHeader}>
      <div className={s.eventText}>
        <Person person={first.users ?? {}} id={first.user_id} compact />
        {' '}<span className={s.eventVerb} data-state={award ? undefined : code}>{verb}</span>{' '}
        {!award && (count > 1 ? count + ' juegos' : game &&
          <Link to={tab + '/' + game.id} aria-label={'Ver en el catálogo · ' + game.title}>{game.title}</Link>)}
      </div>
      <time data-event={code} data-state={award ? undefined : code} dateTime={first.created_at} title={printedDate(localDay(first.created_at))}>
        <Icon size={18} aria-label={award ? 'Logro' : code ? statusLabels[code] : 'Reseña'} />
        {activityAge(first.created_at)}
      </time>
    </header>
  )
}

export function PostCard({ post, owner, detail = false }: { post: Post; owner: string; detail?: boolean }) {
  const tab = useCatalogTab()
  const first = post.items[0]!
  const grouped = post.items.length > 1
  const path = tab + '/post/' + post.id
  const visible = detail ? post.items : post.items.slice(0, groupPreviewSize)
  return (
    <article className={s.panel + ' ' + s.post} data-detail={detail}>
      {detail ? <div className={s.row}>
        <Person person={first.users ?? {}} id={first.user_id} />
        <time dateTime={first.created_at}>{printedDate(localDay(first.created_at))}</time>
      </div> : <ActivityHeader post={post} />}
      {grouped && (
        <h2 data-state={displayStatus(statusOfEvent(first), first.review?.completion_type)}>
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
            {review ? (
              <>
                <ReviewBody game={game} review={review} partners={event.partners} grouped={grouped}
                  view={detail ? 'post' : 'feed'} />
                {!detail && post.id.startsWith('activity/') && (
                  <Link to={tab + '/resena/' + review.id}>Ver reseña</Link>
                )}
              </>
            ) : (
              <div className={s.game}>
                {game?.cover && (
                  <CoverLink cover={game.cover} to={tab + '/' + game.id} aria-label={'Abrir ficha de ' + game.title} className={s.cover}>
                    <img loading="lazy" src={game.cover} alt="" />
                  </CoverLink>
                )}
                <div className={s.stack}>
                  {game ? (
                    <div className={s.titleRow} data-page-title>
                      <Link className={s.title} to={tab + '/' + game.id}>{game.title}</Link>
                    </div>
                  ) : (
                    <strong>
                      {str(event.metadata?.achievement_name) || str(event.metadata?.name) || 'Publicación'}
                    </strong>
                  )}
                  {!grouped && (
                    <strong
                      className={s.status}
                      data-state={achievement ? undefined : displayStatus(statusOfEvent(event), undefined)}
                    >
                      {achievement ? 'Logro desbloqueado' : statusLabels[statusOfEvent(event)] || 'Reseña'}
                    </strong>
                  )}
                </div>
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
            <Like owner={owner} target={{ postId: post.id }} stats={first.stats} compact />
            <Link className={s.commentLink} to={path} state={{ compose: !grouped }}>
              <IconMessageCircle size={20} aria-hidden /> <span className={grouped ? undefined : 'srOnly'}>{grouped ? 'Ver grupo' : 'Comentarios'} · </span>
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
