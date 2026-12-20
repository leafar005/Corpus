import type { ReactNode } from 'react'
import { Link } from 'react-router'
import s from './bar.module.css'

export function AppBar({ children }: { children?: ReactNode }) {
  return (
    <header className={s.bar} data-top-art>
      <div className={s.inner}>
        <Link className={s.brand + ' wordmark'} to="/inicio" aria-label="Corpus" />
        {children}

      </div>
    </header>
  )
}
