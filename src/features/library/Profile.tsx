import { MediaImage } from '../../ui/MediaImage'
import { PageBar, ProfileBar } from '../../ui/BackButton'
import { SettingsLink } from '../../ui/SettingsLink'
import { Playing, usePlayingSync } from './Playing'
import { PlatformLogo, platformStyle } from '../catalog/FilterChoices'
import { IconHeart, IconMessageCircle, IconRepeat, IconSearch } from '@tabler/icons-react'
import { Gallery } from '../../ui/Gallery'
import { FeedSkeleton } from '../social/FeedSkeleton'
import { ReviewToolbar } from './ReviewToolbar'
import { ProfileSkeleton, ProfileFriendsSkeleton } from './ProfileSkeleton'
import { Fragment, useState } from 'react'
import { StoryAvatar, useStories } from '../social/Stories'
import { About, ProfileRows } from './ProfileOverview'
import p from './profile.module.css'
import { IconDots, IconEdit, IconSettings, IconUsers, IconStarFilled } from '@tabler/icons-react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { CoverLink } from '../../ui/CoverLink'
import { getBackend } from '../../data/backend'
import { useAccount } from '../account/AccountLayout'
import { Art, Read, printedDate, useCatalogTab, useRead } from '../catalog/CatalogUI'
import { httpUrl, names, parseGame, str } from '../catalog/model'
import type { Row } from '../catalog/model'
import { Button } from '../../ui/Primitives'
import { SectionLink, SectionNav, SectionPanel } from '../../ui/SectionNav'
import { library, reviews, readProfile, friends } from './data'
import { localDay, effectiveRating, journalDate, statusOf, displayStatus } from './reviewModel'
import { LibraryGrid } from './Library'
import { ProfileEdit } from './ProfileEdit'
import { ReviewBody, ReviewState } from './ReviewSummary'
import { Groups } from './Groups'
import { hasGroups } from './collections'
import { HallOfFame } from './HallOfFame'
import { levelProgress, uuid } from './profileModel'
import { Person, ProfileActions } from '../social/Friends'
import { AuthorHeader } from '../social/AuthorHeader'
import { useQueryClient } from '@tanstack/react-query'
import { previewImages } from '../social/previewImages'
import { PresenceAvatar } from '../../ui/PresenceAvatar'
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
      <h2 className="srOnly">{diary ? 'Diario' : 'Reseñas'}</h2>
      <div className={s.fields + ' ' + p.searchFields}>
        <label>
          <span className="srOnly">Buscar juego</span>
          <span className={p.search}>
            <IconSearch size={19} aria-hidden />
            <input
              type="search"
              placeholder={diary ? 'Buscar…' : 'Buscar reseña por juego…'}
              value={needle}
              onChange={(e) => {
                setNeedle(e.target.value)
                setLimit(30)
              }}
            />
          </span>
        </label>
        {diary && (
          <label>
            <span className="srOnly">Año del diario</span>
            <select
              value={year}
              onChange={(e) => {
                setYear(e.target.value)
                setLimit(30)
              }}
            >
              <option value="">Todos los años</option>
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
        const photos = Array.isArray(row.image_urls)
          ? row.image_urls.map((u) => httpUrl(u)).filter(Boolean)
          : []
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
            <article className={p.entry} data-state={displayStatus(row.status, row.completion_type)}>
              {diary && date && (
                <time dateTime={date} aria-label={printedDate(date)}>
                  {date.slice(8, 10)}
                </time>
              )}
              {game && (
                <CoverLink cover={game.cover} to={tab + '/' + game.id} aria-label={'Abrir ficha de ' + game.title}>
                  <Art src={game.cover} />
                </CoverLink>
              )}
              <div>
                <small>
                  {!diary && <span>{printedDate(date)}</span>}
                  <ReviewState review={row} />
                </small>
                <h3>
                  <Link to={tab + '/resena/' + row.id}>{game?.title ?? 'Ver reseña'}</Link>
                </h3>
                {str(row.comment) && <p>{str(row.comment)}</p>}
                {!!photos.length && (
                  <div className={p.thumbnails}>
                    <Gallery urls={photos} title="Foto de la reseña" />
                  </div>
                )}
                {diary && (
                  <small className={p.details}>
                    {str(row.platform) && (
                      <span className={p.platform} data-platform style={platformStyle(str(row.platform))}>
                        <PlatformLogo name={str(row.platform)} /> {str(row.platform)}
                      </span>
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
                  {rating.toLocaleString('es-ES', { maximumFractionDigits: 2 })}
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
  }
  const view = Object.hasOwn(sections, requested) ? requested : 'resumen'
  const navigate = useNavigate()
  const base = tab + (target ? '/' + target : '')
  const awardsPath = base + '/logros'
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
  const people = useRead('friend-list', [owner], (signal) => friends(owner, signal), valid)
  const profileStories = useStories(valid && requested !== 'editar' ? [owner] : [])
  const friendStories = useStories(view === 'amigos' ? people.data?.map((friend) => friend.id) ?? [] : [])
  const status = statusOf(params.get('estado')) ?? ''
  if (!valid)
    return (
      <div className={s.page}>
        <PageBar fallback={tab} />
        <h1>Perfil no disponible</h1>
      </div>
    )
  if (requested === 'colecciones' && empty) return <Navigate replace to="?vista=resumen" />
  if (requested === 'logros') return <Navigate replace to={awardsPath} />
  return (
    <Read
      query={profile}
      pending={<ProfileSkeleton summary={view === 'resumen'} friends={view === 'amigos'} mine={mine} />}
    >
      {(person) => {
        if (!person)
          return (
            <div className={s.page}>
              <PageBar fallback={tab} />
              <h1>Perfil no disponible</h1>
            </div>
          )
        if (mine && requested === 'editar')
          return (
            <ProfileEdit owner={owner} profile={person} close={() => navigate(base, { replace: true })} />
          )
        const xp = Number(person.xp) || 0
        const progress = levelProgress(xp)
        return (
          <article className={s.page + ' ' + p.profilePage} data-bleed>
            {!mine && (
              <PageBar className={p.publicBack} fallback={tab} overlay caption={person.display_name || person.username} />
            )}
            <header className={p.hero} data-top-art>
              {httpUrl(person.banner_url) && (
                <MediaImage className={p.banner} src={httpUrl(person.banner_url)} alt="" />
              )}
              <div className={p.actions}>
                {mine && (
                  <>
                    <Button variant="outline" onClick={() => navigate('?vista=editar')}>
                      <IconEdit size={18} aria-hidden /> Editar perfil
                    </Button>
                    <SettingsLink to="/ajustes" aria-label="Ajustes" title="Ajustes">
                      <IconSettings size={22} aria-hidden />
                    </SettingsLink>
                  </>
                )}
              </div>
              <div className={p.identity}>
                <StoryAvatar
                  key={owner}
                  name={person.display_name || person.username}
                  target={owner}
                  data={profileStories.data}
                >
                  <PresenceAvatar online={online.has(owner)}>
                    {httpUrl(person.avatar_url) ? (
                      <MediaImage className={p.avatar} src={httpUrl(person.avatar_url)} alt="" fetchPriority="high" />
                    ) : (
                      <span className={p.avatar} aria-hidden>
                        {(person.display_name || person.username).slice(0, 1).toUpperCase()}
                      </span>
                    )}
                  </PresenceAvatar>
                </StoryAvatar>
                <div>
                  <h1>{person.display_name || person.username}</h1>
                  <span>@{person.username}</span>
                  {people.data && (
                    <Link to="?vista=amigos">
                      <IconUsers size={16} aria-hidden />
                      {people.data.length} {people.data.length === 1 ? 'amigo' : 'amigos'}
                    </Link>
                  )}
                </div>
                <Link className={p.level} to={awardsPath} state={{ fromProfile: true }}>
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
            <ProfileBar name={person.display_name || person.username} username={person.username}
              avatar={httpUrl(person.avatar_url)} online={online.has(owner)} hasBack={!mine}>
              <SectionNav label="Secciones del perfil" current={view}>
                  {Object.entries(sections).map(([v, label]) => (
                    <SectionLink
                      key={v}
                      to={'?vista=' + v}
                      aria-current={view === v ? 'page' : undefined}
                    >
                      {label}
                    </SectionLink>
                  ))}
                </SectionNav>
            </ProfileBar>
            <SectionPanel current={view} order={Object.keys(sections)} className={p.layout}>
              {view === 'resumen' && (
                <About
                  key={owner}
                  owner={owner}
                  awardsPath={awardsPath}
                  bio={str(person.bio)}
                  platforms={names(person.platforms)}
                  list={lib.data ?? []}
                />
              )}
              <div className={p.body}>

                {view === 'resumen' && (
                  <>
                    <HallOfFame owner={owner} />
                    <Read query={lib} shape="strip">
                      {(list) => <ProfileRows list={list} />}
                    </Read>
                  </>
                )}
                {view === 'juegos' && (
                  <Read query={lib} shape="grid">
                    {(list) => <LibraryGrid key={status} list={list} initialStatus={status} />}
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
                    <h2 className="srOnly">Amigos</h2>
                    {mine && <Link to={tab + '/amigos'}>Buscar amigos y gestionar solicitudes</Link>}
                    <Read query={people} pending={<ProfileFriendsSkeleton />}>
                      {(list) =>
                        list.length ? (
                          <ul className={p.friends}>
                            {list.map((friend) => (
                              <li key={friend.id}>
                                <Person person={friend} id={friend.id} stories={friendStories.data} />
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
              </div>
            </SectionPanel>
          </article>
        )
      }}
    </Read>
  )
}
export function ReviewPage() {
  const client = useQueryClient()
  const { reviewId = '' } = useParams()
  const { user } = useAccount()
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
      previewImages(client, [row])
      const companions = await getBackend()
        .from('users')
        .select('id,display_name,username,avatar_url')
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
              <AuthorHeader id={str(row.user_id)} person={author ?? {}} created={str(row.created_at)} />
              <ReviewBody
                game={game}
                review={row}
                view="review"
                partners={Array.isArray(row.companions) ? row.companions : undefined}
              />
              <ReviewThread reviewId={reviewId} author={str(row.user_id)} owner={user.id} status={str(row.status)} />
            </article>
          )
        }}
      </Read>
    </div>
  )
}
