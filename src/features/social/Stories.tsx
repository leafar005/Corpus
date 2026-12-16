import { usePlayingSync } from '../library/Playing'
import { StorySkeleton } from './FeedSkeleton'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { useAccount } from '../account/AccountLayout'
import { Read, useRead } from '../catalog/CatalogUI'
import { httpUrl } from '../catalog/model'
import { friends } from '../library/data'
import { stories, viewSlide } from './activity'
import { nameOf, type Post } from './model'
import { StorySlide } from './StorySlide'
import s from './social.module.css'

function useStoryPress() {
  const navigate = useNavigate()
  const timer = useRef<number | undefined>(undefined)
  const start = useRef({ x: 0, y: 0 })
  const held = useRef(false)
  const cancel = useCallback(() => clearTimeout(timer.current), [])
  useEffect(() => cancel, [cancel])
  return (target: string, open: () => void) => ({
    onPointerDown(e: React.PointerEvent) {
      cancel()
      held.current = false
      if (e.button !== 0) return
      start.current = { x: e.clientX, y: e.clientY }
      timer.current = window.setTimeout(() => {
        held.current = true
        void navigate('/actividad/' + target)
      }, 520)
    },
    onPointerMove(e: React.PointerEvent) {
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel()
    },
    onPointerLeave: cancel,
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick(e: React.MouseEvent) {
      if (!held.current || e.detail === 0) open()
    },
  })
}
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
  const group = slides.filter((item) => item.items[0]?.user_id === slide.items[0]?.user_id)
  const position = group.indexOf(slide)
  return (
    <Dialog title={'Historia ' + (position + 1) + ' de ' + group.length} onCancel={close}>
      <StorySlide
        key={slide.id}
        post={slide}
        owner={owner}
        position={position}
        total={group.length}
        hidden={hidden}
        failed={failed}
        paused={paused}
        toggle={() => setPaused(!paused)}
        previous={index > 0 ? () => setIndex(index - 1) : undefined}
        next={index < slides.length - 1 ? () => setIndex(index + 1) : undefined}
        close={close}
      />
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
  const press = useStoryPress()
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
        {...(strip ? press(target, () => setOpen(true)) : { onClick: () => setOpen(true) })}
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
              <Read query={query} shape="stories">
                {() => <p>Sin historias en los últimos 7 días.</p>}
              </Read>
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
  usePlayingSync(ids, owner)
  const press = useStoryPress()
  const query = useRead('stories', [owner, ids], (signal) => stories(owner, ids, signal))
  const [viewer, setViewer] = useState<{ order: string[]; start: number }>()
  const close = useCallback(() => setViewer(undefined), [])
  return (
    <Read query={query} pending={<StorySkeleton />}>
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
                    {person.currently_playing_name ? (
                      <small title={person.currently_playing_name}>
                        Jugando · {person.currently_playing_name}
                      </small>
                    ) : (
                      online.has(person.id) && <small>En línea</small>
                    )}
                  </>
                )
                return list.length ? (
                  <button
                    type="button"
                    className={s.story}
                    data-new={unseen >= 0}
                    key={person.id}
                    aria-label={'Historia de ' + name + (unseen >= 0 ? ' sin ver' : ' vista')}
                    {...press(person.id, () =>
                      setViewer({
                        order: slides.map((p) => p.id),
                        start: slides.indexOf(list[Math.max(0, unseen)]!),
                      }),
                    )}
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
    <Read
      query={people}
      pending={
        <section className={s.stack}>
          <h2>Historias</h2>
          <StorySkeleton />
        </section>
      }
    >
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
