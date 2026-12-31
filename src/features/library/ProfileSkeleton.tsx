import { Bone, Skeleton } from '../../ui/Skeleton'
import s from './library.module.css'
import p from './profile.module.css'

export function FiveCovers() {
  return (
    <div
      className={s.fame}
      role="status"
      aria-busy="true"
      aria-label="Cargando favoritos"
      data-skeleton="fame"
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className={p.frame}>
          <Bone height="100%" />
        </div>
      ))}
    </div>
  )
}

export function ProfileFriendsSkeleton() {
  return (
    <div role="status" data-skeleton="people" aria-busy="true" aria-label="Cargando amigos">
      <ul className={p.friends} aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <li key={i}>
            <div className={p.heading}>
              <Bone width="3.2rem" height="3.2rem" round />
              <Bone width="53%" height="1rem" />
            </div>
            <Bone width="44px" height="44px" round />
            <div className={p.friendLevel}>
              <Bone width="14%" height=".9rem" />
              <Bone width="60%" height=".4rem" />
              <Bone width="12%" height=".9rem" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ProfileSkeleton({
  summary = true,
  mine = true,
  friends = false,
}: {
  summary?: boolean
  mine?: boolean
  friends?: boolean
}) {
  return (
    <div className={s.page + ' ' + p.profilePage} data-bleed data-skeleton="profile" role="status" aria-busy="true">
      <span className="srOnly">Cargando perfil…</span>
      <div className={p.hero} data-top-art aria-hidden>
        <div className={p.actions}>
          {mine ? (
            <>
              <Bone width="8.6rem" height="44px" />
              <Bone width="44px" height="44px" round />
            </>
          ) : (
            <Bone width="6.2rem" height="44px" />
          )}
        </div>
        <div className={p.identity}>
          <span className={p.avatar} data-profile-avatar>
            <Bone height="100%" round />
          </span>
          <div className={p.pendingName}>
            <Bone width="8rem" height="1.5rem" />
            <Bone width="6rem" height=".9rem" />
            <Bone width="5rem" height=".85rem" />
          </div>
          <div className={p.level}>
            <Bone width="7rem" height="1rem" />
            <Bone height=".5rem" />
            <Bone width="11rem" height=".8rem" />
          </div>
        </div>
      </div>
      <div className={p.pendingNav}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Bone key={i} width="4.5rem" height="var(--pill-height)" />
            ))}
          </div>
      <div className={p.layout} aria-hidden>
        {summary && (
          <div className={p.aside}>
            <section className={p.bio}>
              <Bone width="44%" height="1.35rem" />
              <Bone height="1.35rem" />
            </section>
            <section className={p.badges}>
              <Bone width="38%" height="1.35rem" />
              <Bone height="3rem" />
              <Bone width="45%" height="1rem" />
            </section>
            <section>
              <Bone width="65%" height="1.3rem" />
              <div className={p.graph}>
                {[1, 2, 3, 4, 5, 8, 7, 10, 9, 6].map((n) => (
                  <Bone key={n} width="100%" height={n * 9 + '%'} />
                ))}
              </div>
            </section>
          </div>
        )}
        <div className={p.body}>
          {summary ? (
            <>
              <div className={s.group}>
                <div className={s.fameHeading}>
                  <Bone width="9rem" height="1.5rem" />
                </div>
                <FiveCovers />
              </div>
              <div className={p.totals}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i}>
                    <Bone width="62%" height="2.3rem" />
                    <Bone width="77%" height=".8rem" />
                  </div>
                ))}
              </div>
              <section>
                <div className={p.heading}>
                  <Bone width="7rem" height="1.35rem" />
                  <Bone width="5.5rem" height="1.2rem" />
                </div>
                <div className={p.strip}>
                  {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                    <Bone key={i} />
                  ))}
                </div>
              </section>
            </>
          ) : friends ? (
            <section>
              <Bone width="7rem" height="1.4rem" />
              <Bone width="70%" height="1.4rem" />
              <ProfileFriendsSkeleton />
            </section>
          ) : (
            <Skeleton shape="grid" />
          )}
        </div>
      </div>
    </div>
  )
}
