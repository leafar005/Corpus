import { MediaImage, prefetchAvatar } from '../../ui/MediaImage'
import { PresenceAvatar } from '../../ui/PresenceAvatar'
import { usePlayingSync } from '../library/Playing'
import { StorySkeleton } from './FeedSkeleton'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useLongPress } from '../../ui/useLongPress'
import { reduceMotion } from '../../ui/motion'
import { useQueryClient } from '@tanstack/react-query'
import { Dialog } from '../../ui/Dialog'
import { useAccount } from '../account/AccountLayout'
import { Read, useRead } from '../catalog/CatalogUI'
import { httpUrl } from '../catalog/model'
import { friends } from '../library/data'
import { activeStories, stories, viewSlide } from './activity'
import { nameOf, type Post } from './model'
import { StorySlide } from './StorySlide'
import s from './social.module.css'

export type StoryData = ReturnType<typeof activeStories>

export function useStories(ids: string[]) {
  const owner = useAccount().user.id
  const { data, dataUpdatedAt, isError, refetch } = useRead(
    'stories', [owner, ids], (signal) => stories(owner, ids, signal), ids.length > 0,
  )
  // Expire cached stories even if the screen stays open and no new posts arrive.
  const [clock, setClock] = useState(Date.now)
  const active = useMemo(
    () => data && activeStories(data, Math.max(clock, dataUpdatedAt)),
    [clock, data, dataUpdatedAt],
  )
  const expires = active?.expires
  useEffect(() => {
    if (!expires || !Number.isFinite(expires)) return
    const timer = window.setTimeout(() => setClock(Date.now()), Math.max(0, expires - Date.now()) + 1)
    return () => clearTimeout(timer)
  }, [expires])
  return { data: active, isError, refetch }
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
  const [paused, setPaused] = useState(reduceMotion)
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
  const first = index - position
  const after = first + group.length
  function nextPerson() {
    const person = slides[after]?.items[0]?.user_id
    if (!person) return close()
    // The order stays fixed while the strip re-sorts after a view is saved.
    for (let i = after; i < slides.length; i++) {
      const post = slides[i]!
      if (post.items[0]?.user_id !== person) break
      if (post.activities.some((id) => !seen.has(id) && !viewed.current.has(id))) {
        setIndex(i)
        return
      }
    }
    setIndex(after)
  }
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
        next={index + 1 < after ? () => setIndex(index + 1) : after < slides.length ? nextPerson : undefined}
        previousPerson={first > 0 ? () => setIndex(first - 1) : undefined}
        nextPerson={nextPerson}
        close={close}
      />
    </Dialog>
  )
}
export function StoryAvatar({
  target,
  name,
  children,
  data,
}: {
  target: string
  name: string
  children: ReactNode
  data: StoryData | undefined
}) {
  const owner = useAccount().user.id
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const slides = data?.posts.get(target)
  if (!data || !slides?.length) return <span className={s.plainAvatar} data-profile-avatar>{children}</span>
  const unseen = slides.findIndex((post) => post.activities.some((id) => !data.viewed.has(id)))
  return (
    <>
      <button
        type="button"
        className={s.ring}
        data-profile-avatar
        data-new={unseen >= 0}
        aria-label={'Historia de ' + name}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open && (
        <Viewer owner={owner} slides={slides} start={Math.max(0, unseen)} close={close} seen={data.viewed} />
      )}
    </>
  )
}
function Strip({ owner, people }: { owner: string; people: Awaited<ReturnType<typeof friends>> }) {
  const { online } = useAccount()
  const ids = people.map((p) => p.id)
  usePlayingSync(ids, owner)
  const navigate = useNavigate()
  const press = useLongPress()
  const query = useStories(ids)
  const client = useQueryClient()
  useEffect(() => {
    if (query.data || query.isError) return
    for (const person of people.slice(0, 4)) prefetchAvatar(client, httpUrl(person.avatar_url))
  }, [client, people, query.data, query.isError])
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
            <div className={s.strip} data-stories>
              {ordered.map(({ person, list, unseen }) => {
                const name = nameOf(person)
                const url = httpUrl(person.avatar_url)
                const avatar = (
                  <PresenceAvatar online={online.has(person.id)}>
                    {url ? (
                      <MediaImage className={s.avatar} data-story-avatar alt="" src={url} loading="lazy" />
                    ) : (
                      <span className={s.avatar} data-story-avatar>{name.slice(0, 1)}</span>
                    )}
                  </PresenceAvatar>
                )
                const body = (
                  <>
                    {list.length ? <span className={s.ring} data-new={unseen >= 0}>{avatar}</span> : avatar}
                    <span className={s.storyName} title={name}>{name}</span>
                    {person.currently_playing_name && (
                      <small title={person.currently_playing_name}>
                        Jugando · {person.currently_playing_name}
                      </small>
                    )}
                  </>
                )
                return list.length ? (
                  <button
                    type="button"
                    className={s.story}
                    key={person.id}
                    aria-label={'Historia de ' + name + (unseen >= 0 ? ' sin ver' : ' vista')}
                    {...press(() => void navigate('/actividad/' + person.id), () =>
                      setViewer({
                        order: slides.map((p) => p.id),
                        start: slides.indexOf(list[Math.max(0, unseen)]!),
                      }),
                    )}
                  >
                    {body}
                  </button>
                ) : (
                  <Link
                    key={person.id}
                    className={s.story}
                    to={'/actividad/' + person.id}
                    aria-label={'Ver perfil de ' + name}
                  >
                    {body}
                  </Link>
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
        <section className={s.stack + ' ' + s.stories}>
          <h2>Historias</h2>
          <StorySkeleton />
        </section>
      }
    >
      {(list) =>
        list.length ? (
          <section className={s.stack + ' ' + s.stories}>
            <h2>Historias</h2>
            <Strip owner={owner} people={list} />
          </section>
        ) : null
      }
    </Read>
  )
}
