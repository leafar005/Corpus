import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEventHandler, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { SettingsLink } from '../ui/SettingsLink'
import { IconChevronDown, IconChevronLeft, IconSettings } from '@tabler/icons-react'
import type { TabPath } from './navigation'
import s from './sidebar.module.css'

type Shortcut = readonly [title: string, url: string]
const shortcuts: Partial<Record<TabPath, readonly Shortcut[]>> = {
  '/buscar': [
    ['Bundles activos', '/buscar#bundles'],
    ['Juegos populares', '/buscar#populares'],
  ],
  '/actividad': [
    ['Amigos', '/actividad/amigos'],
    ['Notificaciones', '/actividad/notificaciones'],
  ],
  '/mis-juegos': [
    ['En curso y por jugar', '/mis-juegos?vista=activos'],
    ['Mi biblioteca', '/mis-juegos?vista=biblioteca'],
    ['Estantería', '/mis-juegos?vista=estanteria'],
    ['Colecciones', '/mis-juegos?vista=colecciones'],
  ],
  '/perfil': [
    ['Logros', '/perfil?vista=logros'],
    ['Diario', '/perfil?vista=diario'],
    ['Reseñas', '/perfil?vista=resenas'],
    ['Amigos', '/perfil?vista=amigos'],
  ],
}

function ShortcutLinks({ items, close, onKeyDown }: {
  items: readonly Shortcut[]
  close?: () => void
  onKeyDown: (event: KeyboardEvent) => void
}) {
  const { pathname, search, hash } = useLocation()
  const view = new URLSearchParams(search).get('vista')
  const current = view ? pathname + '?vista=' + view : pathname + hash
  return items.map(([name, to]) => (
    <Link
      key={to}
      to={to}
      onClick={close}
      onKeyDown={onKeyDown}
      aria-current={current === to || (to === '/perfil?vista=logros' && pathname.startsWith('/perfil/logros')) ||
        (to === '/mis-juegos?vista=activos' && current === '/mis-juegos') ? 'page' : undefined}
    >
      {name}
    </Link>
  ))
}

type EntryProps = {
  label: string
  icon: ReactNode
  to: string
  active: boolean
  onClick?: MouseEventHandler<HTMLAnchorElement>
}

type RowProps = EntryProps & {
  items?: readonly Shortcut[]
  expanded: boolean
  open?: boolean
  toggle?: () => void
  popup?: string
  show: (label?: string, delay?: number) => void
}

function Row({ label, icon, to, active, onClick, items, expanded, open, toggle, popup, show }: RowProps) {
  const RowLink = to === '/ajustes' ? SettingsLink : Link
  const id = useId()
  const trigger = useRef<HTMLAnchorElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const visible = !expanded && popup === label
  function keys(event: KeyboardEvent) {
    if ((event.key === 'Escape' || event.key === 'ArrowLeft') && (visible || (expanded && open))) {
      event.preventDefault()
      trigger.current?.focus({ preventScroll: true })
      if (expanded) toggle?.()
      else show()
    }
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && panel.current?.contains(event.currentTarget)) {
      event.preventDefault()
      const links = Array.from(panel.current.querySelectorAll('a'))
      const index = links.findIndex((link) => event.currentTarget === link)
      const next = index + (event.key === 'ArrowDown' ? 1 : -1)
      links[(next + links.length) % links.length]?.focus()
    }
    if (event.key === 'ArrowRight' && items && event.target === trigger.current) {
      event.preventDefault()
      if (expanded && !open) toggle?.()
      if (!expanded && !visible) show(label)
      requestAnimationFrame(() => panel.current?.querySelector('a')?.focus())
    }
  }

  // Keep the compact menu beside its icon, even when the sidebar has scrolled.
  useLayoutEffect(() => {
    if (!visible || !trigger.current || !panel.current) return
    const bounds = trigger.current.getBoundingClientRect()
    const menu = panel.current
    menu.style.top = Math.max(8, Math.min(bounds.top, innerHeight - menu.offsetHeight - 8)) + 'px'
  }, [visible])

  return (
    <div
      className={s.group}
      role="group"
      onPointerEnter={(event) => {
        if (!expanded && event.pointerType === 'mouse') show(label, popup && !visible ? 130 : 0)
      }}
      onPointerLeave={() => {
        if (!expanded && !panel.current?.contains(document.activeElement)) show(undefined, 180)
      }}
      onBlur={(event) => {
        if (visible && !event.currentTarget.contains(event.relatedTarget)) show()
      }}
    >
      <div className={s.row} data-current={active}>
        <RowLink
          to={to}
          ref={trigger}
          onKeyDown={keys}
          aria-label={to === '/ajustes' ? 'Ajustes de Corpus' : undefined}
          aria-current={active ? 'page' : undefined}
          aria-expanded={!expanded && items ? visible : undefined}
          aria-controls={!expanded && visible && items ? id : undefined}
          onClick={(event) => {
            show()
            onClick?.(event)
          }}
          onFocus={(event) => {
            if (!expanded && event.currentTarget.matches(':focus-visible')) show(label)
          }}
        >
          {icon}
          <span className={s.label}>{label}</span>
        </RowLink>
        {items && (
          <button
            className={s.disclosure}
            type="button"
            aria-label={'Atajos de ' + label}
            aria-expanded={open}
            aria-controls={expanded ? id : undefined}
            onClick={toggle}
            onKeyDown={keys}
            inert={!expanded}
          >
            <IconChevronDown size={16} aria-hidden />
          </button>
        )}
      </div>
      {items && (
        <div className={s.drawer} data-open={expanded && open} inert={!expanded || !open}>
          <div className={s.clip}>
            <div className={s.links} id={expanded ? id : undefined} ref={expanded ? panel : undefined}>
              <ShortcutLinks items={items} onKeyDown={keys} />
            </div>
          </div>
        </div>
      )}
      {visible && (
        <div id={id} className={s.popup} ref={panel}>
          <div className={s.card}>
            <strong>{label}</strong>
            {items && <ShortcutLinks items={items} close={() => show()} onKeyDown={keys} />}
          </div>
        </div>
      )}
    </div>
  )
}

type Props = {
  tabs: (EntryProps & { path: TabPath })[]
  settings: boolean
  expanded: boolean
  toggle: () => void
}

export function Sidebar({ tabs, settings, expanded, toggle }: Props) {
  const { pathname, search, hash } = useLocation()
  const [group, setGroup] = useState<TabPath>()
  const [popup, setPopup] = useState<string>()
  const timer = useRef<number>(undefined)
  const nav = useId()
  // Give the pointer time to travel diagonally across adjacent rows into the flyout.
  const show = useCallback((label?: string, delay = 0) => {
    window.clearTimeout(timer.current)
    if (delay) timer.current = window.setTimeout(() => setPopup(label), delay)
    else setPopup(label)
  }, [])
  useEffect(() => {
    show()
    return () => window.clearTimeout(timer.current)
  }, [pathname, search, hash, expanded, show])
  useEffect(() => {
    if (!popup) return
    const close = () => show(undefined)
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close)
    return () => {
      window.removeEventListener('keydown', escape)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close)
    }
  }, [popup, show])

  const common = { expanded, popup, show }
  return (
    <aside className={s.sidebar} data-expanded={expanded} aria-label="Barra lateral">
      <div className={s.top}>
        <Link className={s.logo} to="/inicio" aria-label="Corpus" />
        <button
          type="button"
          className={s.toggle}
          aria-label={expanded ? 'Plegar barra lateral' : 'Desplegar barra lateral'}
          title={expanded ? 'Plegar barra lateral' : 'Desplegar barra lateral'}
          aria-expanded={expanded}
          aria-controls={nav}
          onClick={toggle}
        >
          <IconChevronLeft size={17} stroke={2.25} aria-hidden />
        </button>
      </div>
      <nav id={nav} aria-label="Pestañas de Corpus" className={s.nav} onScroll={() => show(undefined)}>
        {tabs.map(({ path, ...entry }) => (
          <Row
            key={path}
            {...common}
            {...entry}
            items={shortcuts[path]}
            open={group === path}
            toggle={() => setGroup(group === path ? undefined : path)}
          />
        ))}
      </nav>
      <div className={s.bottom}>
        <Row
          {...common}
          label="Ajustes"
          icon={<IconSettings size={21} stroke={1.85} aria-hidden />}
          to="/ajustes"
          active={settings}
        />
      </div>
    </aside>
  )
}
