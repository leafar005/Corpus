import { MediaImage } from './MediaImage'
import { PresenceAvatar } from './PresenceAvatar'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { IconArrowLeft } from '@tabler/icons-react'
import { Link, useNavigate, type To } from 'react-router'
import s from './pageBar.module.css'

type BackProps = {
  fallback?: string
  to?: To
  historyBack?: boolean
  label?: string
  overlay?: boolean
  onClick?: () => void
}

export function BackButton({ fallback, to, historyBack, label = 'Volver', overlay, onClick }: BackProps) {
  const navigate = useNavigate()
  const props = {
    className: s.back,
    'data-back-button': '',
    'data-overlay': overlay || undefined,
    'aria-label': label,
    title: label,
    children: <IconArrowLeft size={22} stroke={1.9} aria-hidden />,
  }
  if (to) return <Link {...props} to={to} replace={historyBack} onClick={event => {
    // Keep a real href for new tabs. A normal return should restore the
    // existing history entry, including its scroll position and route state.
    if (!historyBack || !(window.history.state?.idx > 0) || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    void navigate(-1)
  }} />
  return <button type="button" {...props} onClick={onClick ?? (() =>
    window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback ?? '/inicio', { replace: true })
  )} />
}

// Sticky positioning handles the movement. Change the styling only at the two
// thresholds, without re-rendering the page or changing its scroll height.
function usePinned(onPin?: (pinned: boolean) => void) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const bar = ref.current!
    const parent = bar.parentElement!
    let top = 0
    let pinned = false
    const node = bar.querySelector<HTMLElement>('[data-caption]')
    let heading: HTMLElement | null = null
    function update() {
      const rect = bar.getBoundingClientRect()
      // The first row already aligns with the sidebar at rest. Only paint
      // the sticky background once content starts scrolling underneath it.
      const stuck = window.scrollY > 0 && rect.top <= top + (pinned ? 2 : 0.5)
      // Read both positions before changing styles to avoid a second layout
      // on scroll. Async content can replace the heading while pinned.
      if (node && stuck && !heading?.isConnected) {
        heading = parent.querySelector<HTMLElement>('[data-page-title]') ?? parent.querySelector('h1')
      }
      const compact = stuck && (!heading || heading.getBoundingClientRect().top <= rect.bottom + (bar.hasAttribute('data-compact') ? 2 : 0))
      if (stuck !== pinned) {
        pinned = stuck
        bar.toggleAttribute('data-pinned', stuck)
        onPin?.(stuck)
      }
      if (!node) return
      bar.toggleAttribute('data-compact', compact)
      const title = compact ? node.dataset.caption || heading?.textContent || '' : ''
      if (node.textContent !== title) node.textContent = title
    }
    function measure() {
      top = parseFloat(getComputedStyle(bar).top) || 0
      heading = null
      update()
    }
    const observer = new ResizeObserver(measure)
    observer.observe(parent)
    observer.observe(bar)
    measure()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', measure)
    }
  }, [onPin])
  return ref
}

export function PageBar({ caption, children, className = '', ...back }: BackProps & {
  caption?: string
  className?: string
  children?: ReactNode
}) {
  const ref = usePinned()
  return (
    <div ref={ref} className={s.bar + ' ' + className} data-page-bar>
      <BackButton {...back} />
      <span className={s.caption} aria-hidden data-caption={caption ?? ''} />
      {children}
    </div>
  )
}

export function GameTabs({ children }: { children: ReactNode }) {
  const ref = usePinned()
  return <div ref={ref} className={s.gameTabs} data-game-tabs>{children}</div>
}

export function ProfileBar({ name, username, avatar, online, hasBack, children }: {
  name: string
  username: string
  avatar: string
  online: boolean
  hasBack: boolean
  children: ReactNode
}) {
  const [pinned, setPinned] = useState(false)
  const ref = usePinned(setPinned)
  return (
    <div ref={ref} className={s.profile} data-profile-bar data-public={hasBack || undefined}>
      {pinned && <div className={s.identity} data-back={hasBack || undefined}>
        <PresenceAvatar online={online}>
          {avatar ? <MediaImage src={avatar} alt="" /> : <b aria-hidden>{name[0]?.toUpperCase()}</b>}
        </PresenceAvatar>
        <div aria-hidden><strong>{name}</strong><small>@{username}</small></div>
      </div>}
      {children}
    </div>
  )
}
