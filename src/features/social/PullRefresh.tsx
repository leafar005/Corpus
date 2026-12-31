import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { IconArrowDown, IconRefresh } from '@tabler/icons-react'
import { refresh } from './sync'
import s from './social.module.css'

const sections = {
  '/inicio': ['playing', 'playing-scenes', 'global-reviews', 'anticipated', 'bundles'],
  '/buscar': ['search', 'bundles', 'library', 'completions'],
  '/mis-juegos': ['library', 'completions', 'groups', 'shelf', 'shelf-platforms'],
  amigos: ['friend-list', 'pending-users', 'people-search', 'requests', 'relationships'],
}
export function PullRefresh({ section }: { section?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const client = useQueryClient()
  const [pending, setPending] = useState(false)
  const [distance, setDistance] = useState(0)
  useEffect(() => {
    const root = ref.current?.closest<HTMLElement>('#contenido') ?? ref.current?.parentElement
    if (!root || pending) return
    let origin: Touch | undefined
    let delta = 0
    let frame = 0
    const stop = () => {
      root.removeEventListener('touchmove', move)
      cancelAnimationFrame(frame)
      frame = 0
    }
    const reset = () => {
      stop()
      origin = undefined
      delta = 0
      setDistance(0)
    }
    function start(e: TouchEvent) {
      reset()
      if (window.scrollY <= 0 && e.touches.length === 1 && !document.querySelector('dialog[open]')) {
        origin = e.touches[0]
        root!.addEventListener('touchmove', move, { passive: false })
      }
    }
    function move(e: TouchEvent) {
      if (!origin) return
      const current = e.touches[0]
      if (!current || e.touches.length !== 1 || scrollY > 0) return reset()
      const dy = current.clientY - origin.clientY
      if (dy <= 0 || Math.abs(current.clientX - origin.clientX) > dy) return reset()
      if (e.cancelable) e.preventDefault()
      delta = Math.min(110, dy * 0.65)
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0
        setDistance(delta)
      })
    }
    function end() {
      if (delta >= 64) {
        setPending(true)
        const names = sections[section as keyof typeof sections]
        const task = names
          ? client.invalidateQueries({
              queryKey: ['catalog'],
              predicate: (query) => names.includes(String(query.queryKey[1])),
            })
          : refresh(client, 'feed', 'friends', 'notices')
        void task.finally(() => setPending(false))
      }
      reset()
    }
    root.addEventListener('touchstart', start, { passive: true })
    root.addEventListener('touchcancel', reset)
    root.addEventListener('touchend', end)
    return () => {
      root.removeEventListener('touchstart', start)
      stop()
      root.removeEventListener('touchcancel', reset)
      root.removeEventListener('touchend', end)
    }
  }, [client, pending, section])
  return (
    <div
      ref={ref}
      className={s.pull}
      data-refresh=""
      role="status"
      style={{ height: pending ? 48 : distance }}
    >
      {pending ? (
        <>
          <IconRefresh aria-hidden /> Actualizando…
        </>
      ) : (
        distance > 0 && (
          <>
            <IconArrowDown aria-hidden />
            {distance >= 64 ? 'Suelta para actualizar' : 'Desliza para actualizar'}
          </>
        )
      )}
    </div>
  )
}
