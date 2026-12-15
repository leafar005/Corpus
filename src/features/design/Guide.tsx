import { getBackend, configured } from '../../data/backend'
import { canViewDesign } from '../account/display'
import { Navigate } from 'react-router'
import { useEffect } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useOutletContext } from 'react-router'
import { IconAdjustmentsHorizontal, IconCircleDot, IconClick, IconForms, IconLayoutGrid, IconLayoutNavbar, IconPalette, IconBell } from '@tabler/icons-react'
import { guideSections } from './sections'
import { accents, actionColor, modes, parseAppearance } from './appearance'
import type { Appearance, Mode } from './appearance'
import styles from '../../app/layout.module.css'

const icons = [IconPalette, IconClick, IconForms, IconCircleDot, IconLayoutNavbar, IconBell, IconLayoutGrid]
const storageKey = 'corpus.design.appearance'
type GuideState = { appearance: Appearance; change: (patch: Partial<Appearance>) => void }
export function useAppearance() { return useOutletContext<GuideState>() }

export function Guide() {
  const [allowed, setAllowed] = useState<boolean | undefined>(configured ? undefined : false)
  useEffect(() => {
    if (!configured) return
    const { data } = getBackend().auth.onAuthStateChange((_event, session) => setAllowed(canViewDesign(session?.user.email)))
    return () => data.subscription.unsubscribe()
  }, [])
  if (allowed === undefined) return <p role="status">Comprobando sesión…</p>
  return allowed ? <DesignGuide /> : <Navigate replace to="/ajustes" />
}
function DesignGuide() {
  const location = useLocation()
  const section = guideSections.find(item => location.pathname === '/design/' + item.slug) ?? guideSections[0]
  const heading = useRef<HTMLHeadingElement>(null)
  const previous = useRef(section.slug)
  const [appearance, setAppearance] = useState(() => {
    try { return parseAppearance(localStorage.getItem(storageKey)) } catch { return parseAppearance(null) }
  })
  const change = (patch: Partial<Appearance>) => setAppearance(value => ({ ...value, ...patch }))
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = appearance.mode
    root.style.setProperty('--seed', accents[appearance.accent])
    root.style.setProperty('--action', actionColor(accents[appearance.accent]))
    root.style.setProperty('--columns', String(appearance.columns))
    try { localStorage.setItem(storageKey, JSON.stringify(appearance)) } catch { /* Modo privado o cuota agotada. */ }
    return () => {
      delete root.dataset.theme
      root.style.removeProperty('--seed')
      root.style.removeProperty('--action')
      root.style.removeProperty('--columns')
    }
  }, [appearance])
  useLayoutEffect(() => {
    document.title = section.label + ' · Sistema de diseño · Corpus'
    if (previous.current !== section.slug) heading.current?.focus({ preventScroll: true })
    previous.current = section.slug
  }, [section])

  return <>
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link className={styles.brand} to="/design" aria-label="Corpus, sistema de diseño">
          <img src="/icons/Icon-192.png" alt="" width="34" height="34" />Corpus
        </Link>
        <Link to="/ajustes">Ajustes</Link>
        <label className={styles.themeControl}>
          <IconAdjustmentsHorizontal size={18} aria-hidden="true" />
          <span>Tema</span>
          <select aria-label="Tema" value={appearance.mode} onChange={event => change({ mode: event.target.value as Mode })}>
            {Object.entries(modes).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
          </select>
        </label>
      </div>
    </header>
    <div className={styles.layout}>
      <aside className={styles.side}>
        <h1>Sistema de diseño</h1>
        <nav className={styles.sections} aria-label="Secciones de diseño">
          {guideSections.map((item, index) => {
            const Icon = icons[index]!
            return <Link key={item.slug} to={'/design/' + item.slug} aria-current={item === section ? 'page' : undefined}>
              <Icon size={19} aria-hidden="true" />{item.label}
            </Link>
          })}
        </nav>
      </aside>
      <main id="contenido" tabIndex={-1}>
        <h2 className={styles.pageTitle} ref={heading} tabIndex={-1}>{section.label}</h2>
        <Outlet context={{ appearance, change } satisfies GuideState} />
      </main>
    </div>
  </>
}
