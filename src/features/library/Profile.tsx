import { Playing, usePlayingSync } from './Playing'
import { PlatformLogo } from '../catalog/FilterChoices'
import { IconHeart, IconMessageCircle, IconRepeat } from '@tabler/icons-react'
import { Gallery } from '../../ui/Gallery'
import { FeedSkeleton } from '../social/FeedSkeleton'
import { ReviewToolbar } from './ReviewToolbar'
import { ProfileSkeleton, ProfileFriendsSkeleton } from './ProfileSkeleton'
import { Fragment, useState } from 'react'
import { StoryAvatar } from '../social/Stories'
import { About, ProfileRows } from './ProfileOverview'
import p from './profile.module.css'
import { IconDots, IconEdit, IconSettings, IconUsers, IconStarFilled } from '@tabler/icons-react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { getBackend } from '../../data/backend'
import { useAccount } from '../account/AccountLayout'
import { Art, Read, printedDate, useCatalogTab, useRead } from '../catalog/CatalogUI'
import { httpUrl, names, parseGame, str } from '../catalog/model'
import type { Row } from '../catalog/model'
import { Button } from '../../ui/Primitives'
import { SectionNav } from '../../ui/SectionNav'
import { completions, library, reviews, readProfile, friends } from './data'
import { localDay, reviewStatus, effectiveRating, journalDate, statusOf } from './reviewModel'
import { LibraryGrid } from './Library'
import { ProfileEdit } from './ProfileEdit'
import { ReviewSummary } from './ReviewSummary'
import { Groups } from './Groups'
import { hasGroups } from './collections'
import { AwardList } from './Achievements'
import { HallOfFame } from './HallOfFame'
import { levelProgress, uuid } from './profileModel'
import { Person, ProfileActions } from '../social/Friends'
import { ReviewThread } from '../social/Thread'
import s from './library.module.css'

function Journal({ entries, diary }: { entries: Row[]; diary: boolean }) {
  const [year, setYear] = useState(''),
    [needle, setNeedle] = useState(''),
    [limit, setLimit] = useState(30)
  const tab = useCatalogTab()
  const records = entries.filter((row) =>
    diary
      ? ['playing', 'beaten', 'completed'].includes(statusOf(row.status) ?? '')
      : Boolean(str(row.comment)),
  )
  const years = [...new Set(records.map((row) => journalDate(row).slice(0, 4)).filter(Boolean))]
    .sort()
    .reverse()
  const filtered = records.filter(
    (row) =>
      (!diary || journalDate(row).startsWith(year)) &&
      parseGame(row.games)?.title.toLowerCase().includes(needle.toLowerCase()),
  )
  const ids = filtered
    .slice(0, limit)
    .map((row) => str(row.id))
    .filter((id) => uuid.test(id))
  const counts = useRead(
    'review-counts',
    [ids],
    async (signal) => {
      const result = new Map<string, { likes_count: number; comments_count: number }>()
      for (let i = 0; i < ids.length; i += 75) {
        const { data } = await getBackend()
          .rpc('get_review_post_stats', { p_review_ids: ids.slice(i, i + 75) })
          .abortSignal(signal)
          .throwOnError()
        data.forEach((row) => result.set(row.review_id, row))
      }
      return result
    },
    !diary && ids.length > 0,
  )
  if (diary) filtered.sort((a, b) => journalDate(b).localeCompare(journalDate(a)))
  return (
    <section className={s.group}>
      <h2>{diary ? 'Diario' : 'Reseñas'}</h2>
      <div className={s.fields}>
        <label>
          Buscar juego
          <input
            type="search"
            value={needle}
            onChange={(e) => {
              setNeedle(e.target.value)
              setLimit(30)
            }}
          />
        </label>
        {diary && (
          <label>
            Año del diario
            <select
              value={year}
              onChange={(e) => {
                setYear(e.target.value)
                setLimit(30)
              }}
            >
              <option value="">Todos</option>
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {!filtered.length && <p>No hay registros para esta selección.</p>}
      {filtered.slice(0, limit).map((row, i) => {
        const game = parseGame(row.games)
        const rating = effectiveRating(row)
        const stats = counts.data?.get(str(row.id))
        const date = diary ? journalDate(row) : localDay(str(row.created_at))
        const month = date.slice(0, 7)
        return (
          <Fragment key={str(row.id)}>
            {diary && month && (!i || month !== journalDate(filtered[i - 1]!).slice(0, 7)) && (
              <h3 className={p.month}>
                {new Date(month + '-01T12:00Z').toLocaleDateString('es-ES', {
                  month: 'long',
                  year: 'numeric',
                })}
              </h3>
            )}
            <article className={p.entry}>
              {diary && date && (
                <time dateTime={date} aria-label={printedDate(date)}>
                  {date.slice(8, 10)}
                </time>
              )}
              {game && (
                <Link to={tab + '/' + game.id} aria-label={'Abrir ficha de ' + game.title}>
                  <Art src={game.cover} />
                </Link>
              )}
              <div>
                <small>
                  {!diary && printedDate(date) + ' · '}
                  {reviewStatus(row)}
                </small>
                <h3>
                  <Link to={tab + '/resena/' + row.id}>{game?.title ?? 'Ver reseña'}</Link>
                </h3>
                {str(row.comment) && <p>{str(row.comment)}</p>}
                {diary && (
                  <small className={p.details}>
                    {str(row.platform) && (
                      <>
                        <PlatformLogo name={str(row.platform)} /> {str(row.platform)}
                      </>
                    )}
                    {!!row.is_replay && (
                      <>
                        <IconRepeat size={16} aria-hidden /> Rejugada {Number(row.replay_number) || ''}
                      </>
                    )}
                  </small>
                )}
                {!diary && counts.data && (
                  <small className={p.details}>
                    <IconHeart size={16} aria-label="Me gusta" /> {stats?.likes_count ?? 0}
                    <IconMessageCircle size={16} aria-label="Comentarios" /> {stats?.comments_count ?? 0}
                  </small>
                )}
              </div>
              {rating != null && (
                <strong>
                  <IconStarFilled size={16} aria-hidden />
                  {rating.toLocaleString('es-ES', { maximumFractionDigits: 2 })}/10
                </strong>
              )}
            </article>
          </Fragment>
        )
      })}
      {filtered.length > limit && <Button onClick={() => setLimit(limit + 30)}>Mostrar más</Button>}
    </section>
  )
}
function FriendLevel({ xp }: { xp: number }) {
  const { level, current, required } = levelProgress(xp)
  return (
    <div className={p.friendLevel}>
      <strong>Nivel {level}</strong>
      <progress aria-label={'Progreso del nivel ' + level} max={required} value={current} />
      <span>{xp} XP</span>
    </div>
  )
}
export function Profile({ target }: { target?: string }) {
  const { user, online } = useAccount()
  const tab = useCatalogTab()
  const owner = target ?? user.id
  const mine = owner === user.id
  const [params] = useSearchParams()
  const valid = uuid.test(owner)
  const presence = useRead('groups', [owner, 'presence'], (signal) => hasGroups(owner, signal), valid)
  const requested = params.get('vista') ?? ''
  const empty = presence.data === false && !presence.isFetching && !presence.isError
  const sections = {
    resumen: 'Resumen',
    juegos: 'Juegos',
    resenas: 'Reseñas',
    diario: 'Diario',
    ...((presence.data || presence.isError || (requested === 'colecciones' && !empty)) && {
      colecciones: 'Colecciones',
    }),
    amigos: 'Amigos',
    logros: 'Logros',
  }
  const view = Object.hasOwn(sections, requested) ? requested : 'resumen'
  const navigate = useNavigate()
  const base = tab + (target ? '/' + target : '')
  usePlayingSync(valid ? [owner] : [])
  const profile = useRead('profile', [owner], (signal) => readProfile(owner, mine, signal), valid)
  const lib = useRead(
    'library',
    [owner],
    (signal) => library(owner, signal),
    valid && ['resumen', 'juegos'].includes(view),
  )
  const entries = useRead(
    'profile-reviews',
    [owner],
    (signal) => reviews(owner, signal),
    valid && ['diario', 'resenas'].includes(view),
  )
  const history = useRead(
    'completions',
    [owner],
    (signal) => completions(owner, signal),
    valid && view === 'resumen',
  )
  const people = useRead('friend-list', [owner], (signal) => friends(owner, signal), valid)
  const status = statusOf(params.get('estado')) ?? ''
  if (!valid) return <h1>Perfil no disponible</h1>
  if (requested === 'colecciones' && empty) return <Navigate replace to="?vista=resumen" />
  return (
    <Read
      query={profile}
      pending={<ProfileSkeleton summary={view === 'resumen'} friends={view === 'amigos'} mine={mine} />}
    >
      {(person) => {
        if (!person) return <h1>Perfil no disponible</h1>
        if (mine && requested === 'editar')
          return (
            <ProfileEdit owner={owner} profile={person} close={() => navigate(base, { replace: true })} />
          )
        const xp = Number(person.xp) || 0
        const progress = levelProgress(xp)
        return (
          <article className={s.page} data-bleed>
            <header className={p.hero} data-top-art>
              {httpUrl(person.banner_url) && (
                <img className={p.banner} src={httpUrl(person.banner_url)} alt="" />
              )}
              <div className={p.actions}>
                {mine && (
                  <>
                    <Button variant="outline" onClick={() => navigate('?vista=editar')}>
                      <IconEdit size={18} aria-hidden /> Editar perfil
                    </Button>
                    <Link to="/ajustes" aria-label="Ajustes" title="Ajustes">
                      <IconSettings size={22} aria-hidden />
                    </Link>
                  </>
                )}
              </div>
              <div className={p.identity}>
                <StoryAvatar key={owner} name={person.display_name || person.username} target={owner}>
                  {httpUrl(person.avatar_url) ? (
                    <img className={p.avatar} src={httpUrl(person.avatar_url)} alt="" />
                  ) : (
                    <span className={p.avatar} aria-hidden>
                      {(person.display_name || person.username).slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </StoryAvatar>
                <div>
                  <h1>{person.display_name || person.username}</h1>
                  <span>@{person.username}</span>
                  {online.has(owner) && <small> · En línea</small>}
                  {people.data && (
                    <Link to="?vista=amigos">
                      <IconUsers size={16} aria-hidden />
                      {people.data.length} {people.data.length === 1 ? 'amigo' : 'amigos'}
                    </Link>
                  )}
                </div>
                <Link className={p.level} to={base + '/logros'}>
                  <strong>
                    Nivel {progress.level} · {xp} XP
                  </strong>
                  <progress aria-label="Progreso de nivel" value={progress.current} max={progress.required} />
                  <small>{progress.required - progress.current} XP para el siguiente nivel</small>
                </Link>
              </div>
            </header>
            {!mine && <ProfileActions id={owner} />}
            {person.currently_playing_appid ? (
              <Playing app={person.currently_playing_appid} name={person.currently_playing_name} />
            ) : (
              person.currently_playing_name && <p>Jugando en Steam · {person.currently_playing_name}</p>
            )}
            <div className={p.layout}>
              {view === 'resumen' && (
                <About
                  key={owner}
                  history={history.data}
                  bio={str(person.bio)}
                  platforms={names(person.platforms)}
                  list={lib.data ?? []}
                />
              )}
              <div className={p.body}>
                <SectionNav label="Secciones del perfil" current={view}>
                  {Object.entries(sections).map(([v, label]) => (
                    <Link
                      key={v}
                      to={v === 'logros' ? base + '/logros' : '?vista=' + v}
                      aria-current={view === v ? 'page' : undefined}
                    >
                      {label}
                    </Link>
                  ))}
                </SectionNav>
                {view === 'resumen' && (
                  <>
                    <HallOfFame owner={owner} />
                    <Read query={lib} shape="strip">
                      {(list) => <ProfileRows list={list} entries={history.data ?? []} />}
                    </Read>
                  </>
                )}
                {view === 'juegos' && (
                  <Read query={lib} shape="grid">
                    {(list) => <LibraryGrid key={status} list={list} owner={owner} initialStatus={status} />}
                  </Read>
                )}
                {(view === 'diario' || view === 'resenas') && (
                  <Read query={entries} shape="people">
                    {(list) => <Journal key={view} entries={list} diary={view === 'diario'} />}
                  </Read>
                )}
                {view === 'colecciones' && <Groups key={owner} owner={owner} />}
                {view === 'amigos' && (
                  <section>
                    <h2>Amigos</h2>
                    {mine && <Link to={tab + '/amigos'}>Buscar amigos y gestionar solicitudes</Link>}
                    <Read query={people} pending={<ProfileFriendsSkeleton />}>
                      {(list) =>
                        list.length ? (
                          <ul className={p.friends}>
                            {list.map((friend) => (
                              <li key={friend.id}>
                                <Person person={friend} id={friend.id} story />
                                {friend.id !== user.id && (
                                  <details>
                                    <summary
                                      aria-label={'Opciones de ' + (friend.display_name || friend.username)}
                                    >
                                      <IconDots size={20} aria-hidden />
                                    </summary>
                                    <div>
                                      <ProfileActions id={friend.id} />
                                    </div>
                                  </details>
                                )}
                                <FriendLevel xp={Number(friend.xp) || 0} />
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p>No hay amigos.</p>
                        )
                      }
                    </Read>
                  </section>
                )}
                {view === 'logros' && (
                  <AwardList owner={owner} base={tab + (target ? '/' + target : '') + '/logros'} />
                )}
              </div>
            </div>
          </article>
        )
      }}
    </Read>
  )
}
export function ReviewPage() {
  const { reviewId = '' } = useParams()
  const { user } = useAccount()
  const tab = useCatalogTab()
  const query = useRead(
    'review-page',
    [reviewId],
    async (signal) => {
      const { reviewFields, card } = await import('./data')
      const { data } = await getBackend()
        .from('reviews')
        .select(
          reviewFields +
            ',games(' +
            card +
            '),users!reviews_user_id_users_fkey(id,username,display_name,avatar_url)',
        )
        .eq('id', reviewId)
        .abortSignal(signal)
        .maybeSingle()
        .throwOnError()
      const row = data as Row | null
      const ids = Array.isArray(row?.partner_ids) ? row.partner_ids.filter((id) => uuid.test(id)) : []
      if (!row || !ids.length) return row
      const companions = await getBackend()
        .from('users')
        .select('id,display_name,username')
        .in('id', ids)
        .abortSignal(signal)
      row.companions = companions.data ?? []
      return row
    },
    uuid.test(reviewId),
  )
  if (!uuid.test(reviewId))
    return (
      <>
        <ReviewToolbar />
        <h1>Reseña no disponible</h1>
      </>
    )
  return (
    <div className={s.group + ' ' + p.reader}>
      <ReviewToolbar owner={user.id} review={query.data} />
      <Read query={query} pending={<FeedSkeleton detail />}>
        {(row) => {
          if (!row) return <h1>Reseña no disponible</h1>
          const game = parseGame(row.games),
            author = row.users as Row | null
          return (
            <article className={s.group + ' ' + p.review}>
              <header>
                <Person id={str(row.user_id)} person={author ?? {}} />
                <time>{printedDate(localDay(str(row.created_at)))}</time>
              </header>
              <div className={p.reviewGame}>
                {game && (
                  <Link to={tab + '/' + game.id} aria-label={'Abrir ficha de ' + game.title}>
                    <Art src={game.cover} />
                  </Link>
                )}
                <div>
                  <strong>{reviewStatus(row)}</strong>
                  <h1>{game ? <Link to={tab + '/' + game.id}>{game.title}</Link> : 'Reseña'}</h1>
                  <ReviewSummary review={row} />
                </div>
              </div>
              {str(row.comment) && <p>{str(row.comment)}</p>}
              {Array.isArray(row.companions) && row.companions.length > 0 && (
                <div className={s.row}>
                  En compañía de{' '}
                  {row.companions.map((friend) => (
                    <Link key={friend.id} to={tab + '/' + friend.id}>
                      {friend.display_name || friend.username}
                    </Link>
                  ))}
                </div>
              )}
              <div className={p.gallery}>
                {Array.isArray(row.image_urls) && (
                  <Gallery urls={row.image_urls.map(httpUrl).filter(Boolean)} title="Foto de la reseña" />
                )}
              </div>

              <ReviewThread reviewId={reviewId} owner={user.id} status={str(row.status)} />
            </article>
          )
        }}
      </Read>
    </div>
  )
}
