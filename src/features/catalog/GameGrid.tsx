import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { Link } from 'react-router'
import { Art, useCatalogSettings, useCatalogTab } from './CatalogUI'
import { statusLabels } from './model'
import type { Game } from './model'
import s from './catalog.module.css'

type Props = { list: Game[]; badges?: Map<number, { status: string; rating?: number }>; onSelect?: (game: Game) => void; caption?: (game: Game) => ReactNode }
export function GameGrid({ list, badges, onSelect, caption }: Props) {
  const tab = useCatalogTab()
  const mobile = useCatalogSettings().mobile_grid_columns
  const root = useRef<HTMLDivElement>(null)
  const [geometry, setGeometry] = useState({ width: 0, top: 0 })
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const measure = () => {
      const bounds = el.getBoundingClientRect()
      const top = Math.round(window.scrollY + bounds.top)
      setGeometry(old => old.width === bounds.width && old.top === top ? old : { width: bounds.width, top })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    observer.observe(document.body)
    measure()
    return () => observer.disconnect()
  }, [])
  const columns = geometry.width >= 700 ? Math.max(4, Math.floor(geometry.width / 155)) : mobile
  const virtual = list.length >= 35
  const windowRows = useWindowVirtualizer({
    count: virtual ? Math.ceil(list.length / columns) : 0, estimateSize: () => geometry.width / columns * 1.4 + 66,
    scrollMargin: geometry.top, overscan: 3,
  })
  const card = (game: Game) => {
    const badge = badges?.get(game.id)
    const contents = <>
      <Art src={game.cover} className={s.cover} /><strong>{game.title}</strong>
      {badge && <small>{statusLabels[badge.status] || badge.status}{badge.rating !== undefined && ' · ' + badge.rating + '/10'}</small>}
      {caption?.(game)}
    </>
    return onSelect ? <button type="button" className={s.game} key={game.id} onClick={()=>onSelect(game)}>{contents}</button>
      : <Link key={game.id} to={tab + '/' + game.id} className={s.game}>{contents}</Link>
  }
  return <div ref={root} style={{ '--grid-count': columns } as CSSProperties}>
    {virtual ? <div style={{ height: windowRows.getTotalSize(), position: 'relative' }}>{windowRows.getVirtualItems().map(row =>
      <div key={row.key} className={s.grid + ' ' + s.virtualRow} ref={windowRows.measureElement} data-index={row.index}
        style={{ transform: 'translateY(' + (row.start - geometry.top) + 'px)' }}>
        {list.slice(row.index * columns, (row.index + 1) * columns).map(card)}
      </div>)}</div> : <div className={s.grid}>{list.map(card)}</div>}
  </div>
}
