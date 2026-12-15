import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { IconPalette, IconSettings, IconUserCircle } from '@tabler/icons-react'
import s from './bar.module.css'

export function AppBar({ children }: { children?: ReactNode }) {
  return (
    <header className={s.bar}>
      <div className={s.inner}>
        <Link className={s.brand} to="/inicio" aria-label="Corpus" />
        {children}
        <nav className={s.tools} aria-label="Cuenta y ajustes">
          <NavLink to="/design" title="Diseño" aria-label="Diseño">
            <IconPalette aria-hidden />
          </NavLink>
          <NavLink to="/ajustes" title="Ajustes" aria-label="Ajustes">
            <IconSettings aria-hidden />
          </NavLink>
          <NavLink to="/cuenta" title="Cuenta" aria-label="Cuenta">
            <IconUserCircle aria-hidden />
          </NavLink>
        </nav>
      </div>
    </header>
  )
}
