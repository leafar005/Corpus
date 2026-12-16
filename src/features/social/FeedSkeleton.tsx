import { Bone } from '../../ui/Skeleton'
import s from './social.module.css'

export function StorySkeleton() {
  return (
    <div
      className={s.strip}
      data-skeleton="stories"
      role="status"
      aria-label="Cargando historias"
      aria-busy="true"
    >
      {Array.from({ length: 14 }, (_, i) => (
        <div className={s.story} key={i} aria-hidden>
          <div className={s.avatar} data-story-avatar>
            <Bone width="100%" height="100%" round />
          </div>
          <div className={s.pendingStory}>
            <Bone width="3.25rem" height=".8rem" />
          </div>
        </div>
      ))}
    </div>
  )
}
export function FeedSkeleton({ detail = false }: { detail?: boolean }) {
  return (
    <div
      className={s.stack}
      data-skeleton={detail ? 'post' : 'feed'}
      role="status"
      aria-label="Cargando publicaciones"
      aria-busy="true"
    >
      {(detail ? [0] : [0, 1]).map((i) => (
        <div key={i} className={s.panel + ' ' + s.post} data-detail={detail} aria-hidden>
          <div className={s.row}>
            <Bone width="2.6rem" height="2.6rem" round />
            <Bone width="23%" height="1rem" />
            <time>
              <Bone width="min(38vw,9rem)" height=".8rem" />
            </time>
          </div>
          <div className={s.game}>
            <div className={s.cover}>
              <Bone height="100%" />
            </div>
            <div className={s.stack}>
              <Bone width="5.5rem" height="1.7rem" />
              <Bone width="72%" height="1.4rem" />
              <div className={s.pendingMeta}>
                <Bone width="4.9rem" height="1.7rem" />
                <Bone width="6rem" height="1.7rem" />
                <Bone width="3.6rem" height="1.7rem" />
              </div>
            </div>
          </div>
          <div className={s.stack}>
            <Bone width="96%" height=".95rem" />
            {detail && <Bone width="88%" height=".95rem" />}
            <Bone width="64%" height=".95rem" />
          </div>
          <div className={s.row + ' ' + s.reactions}>
            <Bone width="6rem" height="2.4rem" />
            <Bone width="7rem" height="2.4rem" />
          </div>
        </div>
      ))}
    </div>
  )
}
