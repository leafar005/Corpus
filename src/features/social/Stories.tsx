import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { useAccount } from '../account/AccountLayout'
import { Read, useRead } from '../catalog/CatalogUI'
import { httpUrl } from '../catalog/model'
import { friends } from '../library/data'
import { stories, viewSlide } from './activity'
import { nameOf, type Post } from './model'
import { PostCard } from './PostCard'
import s from './social.module.css'

function Viewer({
  owner,
  slides,
  start,
  close,
  seen,
}: {
  owner: string
  slides: Post[]
  start: number
  close: () => void
  seen: Set<string>
}) {
  const [current, setIndex] = useState(start)
  const index = Math.min(slides.length - 1, current)
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [failed, setFailed] = useState(false)
  const slide = slides[index]!
  const client = useQueryClient()
  const viewed = useRef(new Set<string>())
  const [hidden, setHidden] = useState(document.hidden)
  useEffect(() => {
    const change = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  useEffect(() => {
    if (hidden || slide.items[0]?.user_id === owner) return
    const ids = slide.activities.filter((id) => !viewed.current.has(id) && !seen.has(id))
    if (!ids.length) return
    ids.forEach((id) => viewed.current.add(id))
    void viewSlide(owner, ids)
      .then(() => client.invalidateQueries({ queryKey: ['catalog', 'stories'] }))
      .catch(() => {
        ids.forEach((id) => viewed.current.delete(id))
        setFailed(true)
      })
  }, [client, owner, slide, hidden, seen])
  const last = index === slides.length - 1
  useEffect(() => {
    if (paused || hidden) return
    const timer = setTimeout(() => {
      if (last) close()
      else setIndex(index + 1)
    }, 10000)
    return () => clearTimeout(timer)
  }, [index, last, paused, hidden, close])
  return (
    <Dialog title={'Historia ' + (index + 1) + ' de ' + slides.length} onCancel={close}>
      <div className={s.stack + ' ' + s.viewer}>
        <progress aria-label="Historias" max={slides.length} value={index + 1} />
        <div className={s.row}>
          <Button variant="ghost" onClick={() => setPaused(!paused)}>
            {paused ? 'Reanudar' : 'Pausar'}
          </Button>
          <Button variant="ghost" onClick={close}>
            Cerrar
          </Button>
        </div>
        <PostCard key={slide.id} post={slide} owner={owner} />
        {failed && <p role="alert">No se pudo guardar una vista.</p>}
        <div className={s.row}>
          <Button variant="outline" disabled={!index} onClick={() => setIndex(index - 1)}>
            Anterior
          </Button>
          <Button onClick={() => (last ? close() : setIndex(index + 1))}>{last ? 'Terminar' : 'Siguiente'}</Button>
        </div>
      </div>
    </Dialog>
  )
}
export function StoryAvatar({
  target,
  name,
  children,
  lazy = false,
  strip = false,
}: {
  target: string
  name: string
  children: ReactNode
  lazy?: boolean
  strip?: boolean
}) {
  const owner = useAccount().user?.id
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const query = useRead(
    'stories',
    [owner, [target]],
    (signal) => stories(owner!, [target], signal),
    Boolean(owner) && (!lazy || open),
  )
  if (!owner) return children
  const slides = query.data?.posts.get(target) ?? []
  const unseen = slides.findIndex((post) => post.activities.some((id) => !query.data?.viewed.has(id)))
  return (
    <>
      <button
        type="button"
        className={strip ? s.story : s.ring}
        data-new={unseen >= 0}
        aria-label={'Historia de ' + name}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open &&
        (query.data && slides.length ? (
          <Viewer
            owner={owner}
            slides={slides}
            start={Math.max(0, unseen)}
            close={close}
            seen={query.data.viewed}
          />
        ) : (
          <Dialog title={'Historia de ' + name} onCancel={close}>
            <div className={s.stack}>
              <Read query={query}>{() => <p>Sin historias en los últimos 7 días.</p>}</Read>
              {owner !== target && (
                <Link to={'/actividad/' + target} onClick={close}>
                  Ver perfil
                </Link>
              )}
              <Button onClick={close}>Cerrar</Button>
            </div>
          </Dialog>
        ))}
    </>
  )
}
function Strip({ owner, people }: { owner: string; people: Awaited<ReturnType<typeof friends>> }) {
  const { online } = useAccount()
  const ids = people.map((p) => p.id)
  const query = useRead('stories', [owner, ids], (signal) => stories(owner, ids, signal))
  const [viewer, setViewer] = useState<{ order: string[]; start: number }>()
  const close = useCallback(() => setViewer(undefined), [])
  return (
    <Read query={query}>
      {({ posts, viewed }) => {
        const ordered = people
          .map((person) => {
            const list = posts.get(person.id) ?? []
            const unseen = list.findIndex((post) => post.activities.some((id) => !viewed.has(id)))
            const score =
              (unseen >= 0 ? 8 : list.length ? 4 : 0) +
              (person.currently_playing_name ? 2 : 0) +
              (online.has(person.id) ? 1 : 0)
            return { person, list, unseen, score }
          })
          .sort((a, b) => b.score - a.score || b.person.xp - a.person.xp)
        const slides = ordered.flatMap((item) => item.list)
        const lookup = new Map(slides.map((post) => [post.id, post]))
        const sequence = viewer?.order.flatMap((id) => lookup.get(id) ?? []) ?? []
        return (
          <>
            <div className={s.strip}>
              {ordered.map(({ person, list, unseen }) => {
                const name = nameOf(person)
                const url = httpUrl(person.avatar_url)
                const body = (
                  <>
                    {url ? (
                      <img className={s.avatar} alt="" src={url} />
                    ) : (
                      <span className={s.avatar}>{name.slice(0, 1)}</span>
                    )}
                    <span>{name}</span>
                    {online.has(person.id) && <small>En línea</small>}
                  </>
                )
                return list.length ? (
                  <button
                    type="button"
                    className={s.story}
                    data-new={unseen >= 0}
                    key={person.id}
                    aria-label={'Historia de ' + name + (unseen >= 0 ? ' sin ver' : ' vista')}
                    onClick={() =>
                      setViewer({
                        order: slides.map((p) => p.id),
                        start: slides.indexOf(list[Math.max(0, unseen)]!),
                      })
                    }
                  >
                    {body}
                  </button>
                ) : (
                  <StoryAvatar key={person.id} target={person.id} name={name} strip lazy>
                    {body}
                  </StoryAvatar>
                )
              })}
            </div>
            {viewer && sequence.length === viewer.order.length && (
              <Viewer owner={owner} slides={sequence} start={viewer.start} close={close} seen={viewed} />
            )}
          </>
        )
      }}
    </Read>
  )
}
export function Stories({ owner }: { owner: string }) {
  const people = useRead('friend-list', [owner], (signal) => friends(owner, signal))
  return (
    <Read query={people}>
      {(list) =>
        list.length ? (
          <section className={s.stack}>
            <h2>Historias</h2>
            <Strip owner={owner} people={list} />
          </section>
        ) : null
      }
    </Read>
  )
}
