import { MediaImage } from '../../ui/MediaImage'
import { PresenceAvatar } from '../../ui/PresenceAvatar'
import { PageBar } from '../../ui/BackButton'
import { Bone } from '../../ui/Skeleton'
import { StoryAvatar, useStories, type StoryData } from './Stories'
import { WindowList } from './WindowList'
import { useEffect, useId, useRef, useState } from 'react'
import { IconX } from '@tabler/icons-react'
import { Link, useSearchParams } from 'react-router'
import { SectionLink, SectionPanel } from '../../ui/SectionNav'
import { getBackend } from '../../data/backend'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { useAccount } from '../account/AccountLayout'
import { Read, useCatalogTab, useRead } from '../catalog/CatalogUI'
import { httpUrl, str, type Row } from '../catalog/model'
import { uuid, levelProgress } from '../library/profileModel'
import { allPages, friends } from '../library/data'
import { directoryByIds, directorySearch } from './activity'
import { nameOf, relationships } from './model'
import { useAction } from './sync'
import type { Pair } from './tables'
import s from './social.module.css'

export function PersonAvatar({ person, id }: { person: Row; id: string }) {
  const tab = useCatalogTab()
  const { online } = useAccount()
  const url = httpUrl(person.avatar_url)
  const name = nameOf(person)
  const avatar = (
    <PresenceAvatar online={online.has(id)}>
      {url ? (
        <MediaImage alt="" className={s.avatar} src={url} loading="lazy" />
      ) : (
        <span aria-hidden className={s.avatar}>{name.slice(0, 1).toUpperCase()}</span>
      )}
    </PresenceAvatar>
  )
  return uuid.test(id) ? (
    <Link className={s.headerAvatar} to={tab + '/' + id} tabIndex={-1} aria-label={'Perfil de ' + name}>
      {avatar}
    </Link>
  ) : (
    <span className={s.headerAvatar}>{avatar}</span>
  )
}

export function Person({ person, id, stories, compact }: { person: Row; id: string; stories?: StoryData; compact?: boolean }) {
  const tab = useCatalogTab()
  const { online } = useAccount()
  const url = httpUrl(person.avatar_url)
  const name = nameOf(person)
  const avatar = (
    <PresenceAvatar online={online.has(id)}>
      {url ? (
        <MediaImage alt="" className={s.avatar} src={url} loading="lazy" />
      ) : (
        <span aria-hidden className={s.avatar}>{name.slice(0, 1).toUpperCase()}</span>
      )}
    </PresenceAvatar>
  )
  const body = compact ? <strong>{name}</strong> : (
    <span>
      <strong>{name}</strong>
      {str(person.username) && name !== person.username && <small> @{str(person.username)}</small>}
      {str(person.currently_playing_name) && <small> · Jugando a {str(person.currently_playing_name)}</small>}
    </span>
  )
  if (stories?.posts.has(id) && uuid.test(id))
    return (
      <div className={s.person}>
        <StoryAvatar target={id} name={name} data={stories}>
          {avatar}
        </StoryAvatar>
        <Link to={tab + '/' + id}>{body}</Link>
      </div>
    )
  return uuid.test(id) ? (
    <Link className={s.person} to={tab + '/' + id}>
      {avatar}
      {body}
    </Link>
  ) : (
    <span className={s.person}>{body}</span>
  )
}
function useRelationships(owner: string) {
  return useRead(
    'relationships',
    [owner],
    async (signal) => {
      const pairs = await allPages((a, b) =>
        getBackend()
          .from('friendships')
          .select('requester_id,addressee_id,status')
          .or('requester_id.eq.' + owner + ',addressee_id.eq.' + owner)
          .order('requester_id')
          .order('addressee_id')
          .range(a, b)
          .abortSignal(signal),
      )
      return relationships(owner, pairs as Pair[])
    },
    uuid.test(owner),
  )
}
function Actions({ owner, id, pair }: { owner: string; id: string; pair?: Pair }) {
  const { busy, run, error } = useAction(owner, 'friends', 'notices')
  const [confirm, setConfirm] = useState(false)
  if (!uuid.test(id) || owner === id) return null
  const remove = () =>
    run(
      async () => {
        if (!pair) return
        const { requester_id, addressee_id, status } = pair
        await getBackend()
          .from('friendships')
          .delete()
          .match({ requester_id, addressee_id, status })
          .select('requester_id')
          .single()
          .throwOnError()
      },
      () => setConfirm(false),
    )
  return (
    <div className={s.row}>
      {!pair ? (
        <Button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await getBackend()
                .from('friendships')
                .insert({ requester_id: owner, addressee_id: id, status: 'pending' })
                .throwOnError()
            })
          }
        >
          Enviar solicitud
        </Button>
      ) : pair.status === 'accepted' ? (
        <>
          <Button variant="outline" onClick={() => setConfirm(true)}>
            Eliminar amistad
          </Button>
          {confirm && (
            <Dialog title="¿Eliminar esta amistad?" onCancel={() => setConfirm(false)}>
              <p>Dejaréis de ver vuestra actividad compartida.</p>
              <div className={s.row}>
                <Button disabled={busy} onClick={() => void remove()}>
                  Eliminar
                </Button>
                <Button variant="outline" onClick={() => setConfirm(false)}>
                  Volver
                </Button>
              </div>
              {error && <p role="alert">{error}</p>}
            </Dialog>
          )}
        </>
      ) : pair.requester_id === owner ? (
        <Button disabled={busy} variant="outline" onClick={() => void remove()}>
          Cancelar solicitud
        </Button>
      ) : (
        <>
          <Button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await getBackend()
                  .from('friendships')
                  .update({ status: 'accepted' })
                  .match({ requester_id: id, addressee_id: owner, status: 'pending' })
                  .select('requester_id')
                  .single()
                  .throwOnError()
              })
            }
          >
            Aceptar
          </Button>
          <Button disabled={busy} variant="outline" onClick={() => void remove()}>
            Rechazar
          </Button>
        </>
      )}
      {!confirm && error && <p role="alert">{error}</p>}
    </div>
  )
}
export function ProfileActions({ id }: { id: string }) {
  const owner = useAccount().user.id
  const links = useRelationships(owner)
  if (owner === id) return null
  return (
    <Read query={links} shape="button">
      {(pairs) => <Actions owner={owner} id={id} pair={pairs.get(id)} />}
    </Read>
  )
}
function PendingFriends({ tabs = false }: { tabs?: boolean }) {
  return (
    <div
      className={s.page}
      data-skeleton="friends"
      role="status"
      aria-busy="true"
      aria-label="Cargando amigos"
    >
      {tabs && (
        <div className={s.row} aria-hidden>
          {[1, 2, 3].map((i) => (
            <Bone key={i} width="7rem" height="44px" />
          ))}
        </div>
      )}
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className={s.panel} aria-hidden>
          <div className={s.row}>
            <div className={s.person}>
              <Bone width="3.2rem" height="3.2rem" round />
              <Bone width="min(27vw,12rem)" height="1.1rem" />
            </div>
            <Bone width="min(37vw,10rem)" height="44px" />
          </div>
        </div>
      ))}
    </div>
  )
}
export function Friends() {
  const owner = useAccount().user.id
  const [params, update] = useSearchParams()
  const tab = useCatalogTab()
  const urlQ = params.get('q') ?? ''
  const [prevQ, setPrevQ] = useState(urlQ)
  const [input, setInput] = useState(urlQ)
  if (prevQ !== urlQ) {
    setPrevQ(urlQ)
    setInput(urlQ)
  }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const searchId = useId()
  const searchInput = useRef<HTMLInputElement>(null)
  const requested = params.get('ver') ?? ''
  const view = ['recibidas', 'enviadas', 'buscar'].includes(requested) ? requested : 'lista'
  const query = (params.get('q') ?? '').trim().slice(0, 60)
  const links = useRelationships(owner)
  const ids = [...(links.data ?? [])]
    .filter(
      ([, pair]) =>
        pair.status === 'pending' && (view === 'recibidas' ? pair.addressee_id : pair.requester_id) === owner,
    )
    .map(([id]) => id)
  const accepted = useRead(
    'friend-list',
    [owner],
    (signal) => friends(owner, signal),
    view === 'lista',
  )
  const stories = useStories(view === 'lista' ? accepted.data?.map((person) => person.id) ?? [] : [])
  const pending = useRead(
    'pending-users',
    [ids],
    async (signal) => {
      const profiles = new Map<string, Row>()
      const data = await directoryByIds(ids, signal)
      data.forEach((p) => profiles.set(str(p.id), p))
      return ids.map((id) => profiles.get(id) ?? { id })
    },
    ['recibidas', 'enviadas'].includes(view),
  )
  const search = useRead(
    'people-search',
    [query],
    (signal) => directorySearch(owner, query, signal),
    !!query && view === 'buscar',
  )
  return (
    <div className={s.page}>
      <PageBar fallback={tab} />
      <h1>Amigos</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          clearTimeout(timer.current)
          const next = input.trim().slice(0, 60)
          if (next) update({ ver: 'buscar', q: next }, { replace: view === 'buscar', preventScrollReset: true })
          else if (view === 'buscar') update({}, { replace: true, preventScrollReset: true })
        }}
        className={s.row + ' ' + s.find}
      >
        <div className={s.findField}>
          <label htmlFor={searchId}>Buscar usuario</label>
          <div className={s.searchField}>
            <input
              ref={searchInput}
              id={searchId}
              type="search"
              placeholder="Buscar por nombre de usuario…"
              value={input}
              maxLength={60}
              onChange={(e) => {
                const value = e.target.value
                setInput(value)
                clearTimeout(timer.current)
                const next = value.trim().slice(0, 60)
                timer.current = setTimeout(() => {
                  if (next) update({ ver: 'buscar', q: next }, { replace: view === 'buscar', preventScrollReset: true })
                  else if (view === 'buscar') update({}, { replace: true, preventScrollReset: true })
                }, 250)
              }}
            />
            {input.length > 0 && (
              <button
                type="button"
                className={s.searchClear}
                aria-label="Borrar texto"
                title="Borrar texto"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  clearTimeout(timer.current)
                  setInput('')
                  if (view === 'buscar') update({}, { replace: true, preventScrollReset: true })
                  searchInput.current?.focus({ preventScroll: true })
                }}
              >
                <IconX size={16} stroke={2.2} aria-hidden />
              </button>
            )}
          </div>
        </div>
      </form>
      <Read query={links} pending={<PendingFriends tabs />}>
        {(pairs) => {
          const received = [...pairs.values()].filter(
            (p) => p.status === 'pending' && p.addressee_id === owner,
          ).length
          const sent = [...pairs.values()].filter(
            (p) => p.status === 'pending' && p.requester_id === owner,
          ).length
          return (
            <>
              <nav aria-label="Amistades" className={s.row}>
                {Object.entries({
                  lista: 'Mis amigos',
                  recibidas: 'Recibidas · ' + received,
                  enviadas: 'Enviadas · ' + sent,
                }).map(([key, title]) => (
                  <SectionLink aria-current={key === view ? 'page' : undefined} key={key} to={'?ver=' + key}>
                    {title}
                  </SectionLink>
                ))}
              </nav>
              <SectionPanel current={view} order={['lista', 'recibidas', 'enviadas', 'buscar']} className={s.stack}>
                {view === 'buscar' && !query ? (
                  <p>Escribe un nombre de usuario.</p>
                ) : (
                  <Read<Row[]>
                    pending={<PendingFriends />}
                    query={view === 'buscar' ? search : view === 'lista' ? accepted : pending}
                  >
                    {(list) => (
                      <>
                        {!list.length && (
                          <p>
                            {view === 'buscar'
                              ? 'Sin resultados.'
                              : view === 'lista'
                                ? 'Busca a alguien para empezar a compartir juegos.'
                                : 'No hay solicitudes pendientes.'}
                          </p>
                        )}
                        <WindowList items={list} id={(person) => str(person.id)} estimate={120}>
                          {(person) => (
                            <article key={str(person.id)} className={s.panel}>
                              <div className={s.row}>
                                <Person stories={stories.data} person={person} id={str(person.id)} />
                                {view === 'lista' && (
                                  <small className={s.xpTag}>
                                    Nivel {levelProgress(Number(person.xp) || 0).level} · {Number(person.xp) || 0} XP
                                  </small>
                                )}
                                <Actions owner={owner} id={str(person.id)} pair={pairs.get(str(person.id))} />
                              </div>
                            </article>
                          )}
                        </WindowList>
                      </>
                    )}
                  </Read>
                )}
              </SectionPanel>
            </>
          )
        }}
      </Read>
    </div>
  )
}
