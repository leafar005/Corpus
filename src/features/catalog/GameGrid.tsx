import { desktopColumns } from '../../ui/gridColumns'
import { memo, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { windowOffset } from '../../ui/windowOffset'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { Link } from 'react-router'
import { useAccount } from '../account/AccountLayout'
import { Art, useCatalogSettings, useCatalogTab } from './CatalogUI'
import { useCoverMarks } from './useCoverMarks'
import { CoverMarks, statusIcons } from './CoverMarks'
import { statusOf } from '../library/reviewModel'
import { statusLabels } from './model'
import type { Game } from './model'
import s from './catalog.module.css'

type Props = {
  list: Game[]
  badges?: Map<number, { status: string; rating?: number }>
  types?: Map<number, string>
  onSelect?: (game: Game) => void
  caption?: (game: Game) => ReactNode
}
// Scrolling changes the visible rows, but most cards stay in the same row.
const GameCard = memo(function GameCard({
  game,
  tab,
  badges,
  types,
  caption,
  onSelect,
}: Omit<Props, 'list'> & { game: Game; tab: string }) {
  const badge = badges?.get(game.id)
  const status = badge && (statusLabels[badge.status] || badge.status)
  const type = types?.get(game.id)
  // Use the status as the empty cover itself, without drawing a second gamepad.
  const placeholder = !game.cover && !badge?.rating && (!type || type === 'none') && statusOf(badge?.status)
  const contents = (
    <>
      <span className={s.frame}>
        <Art
          src={game.cover}
          className={s.cover}
          placeholder={placeholder ? statusIcons[placeholder] : undefined}
        />
        {(!placeholder || !!game.category) && (
          <CoverMarks category={game.category} badge={placeholder ? undefined : badge} type={type} />
        )}
      </span>
      <strong data-cover-title={game.cover ? '' : undefined}>{game.title}</strong>
      {badge && (
        <small data-cover-title="" className={s.gameStatus}>
          {status}
          {badge.rating !== undefined && <span className="srOnly">{' · ' + badge.rating + '/10'}</span>}
        </small>
      )}
      {caption && (
        <span data-cover-title="" className={s.caption}>
          {caption(game)}
        </span>
      )}
    </>
  )
  const tile = (
    <Link title={game.title} to={tab + '/' + game.id} className={s.game}>
      {contents}
    </Link>
  )
  return onSelect ? (
    <div className={s.pick}>
      {tile}
      <button type="button" aria-label={game.title} onClick={() => onSelect(game)}>
        Seleccionar
      </button>
    </div>
  ) : (
    tile
  )
})

export function GameGrid({ list, badges, types, onSelect, caption }: Props) {
  const personal = useCoverMarks(!badges)
  const tab = useCatalogTab()
  const mobile = useCatalogSettings().mobile_grid_columns
  const titles = useAccount().titles.visible
  const root = useRef<HTMLDivElement>(null)
  const rowHeight = useRef(0)
  const [geometry, setGeometry] = useState({ width: 0, top: 0 })
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const measure = () => {
      const bounds = el.getBoundingClientRect()
      const top = Math.round(window.scrollY + bounds.top)
      setGeometry((old) =>
        old.width === bounds.width && old.top === top ? old : { width: bounds.width, top },
      )
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    observer.observe(document.body)
    measure()
    return () => observer.disconnect()
  }, [])
  const columns = desktopColumns(geometry.width) ?? mobile
  const virtual = list.length >= 35
  const ready = virtual && geometry.width > 0
  const windowRows = useWindowVirtualizer<HTMLDivElement>({
    observeElementOffset: windowOffset,
    // Reserve the scroll range on the first commit. The router restores the
    // previous offset before the width measurement can cause another render.
    count: virtual ? Math.ceil(list.length / columns) : 0,
    directDomUpdates: true,
    estimateSize: () => rowHeight.current || (geometry.width ? (geometry.width / columns) * (4 / 3) + 16 : 256),
    scrollMargin: geometry.top,
    // Keep two full rows on each side, even on a wide desktop grid.
    overscan: 2,
  })
  useLayoutEffect(() => {
    // A row that crosses the top of the viewport must not move the restored
    // position when its caption is measured. Only compensate rows above it.
    windowRows.shouldAdjustScrollPositionOnItemSizeChange = (row, _, instance) =>
      row.end <= (instance.scrollOffset ?? 0) && instance.scrollDirection !== 'backward'
  }, [windowRows])
  useLayoutEffect(() => {
    if (!ready) return
    // Sample the rendered layout once per width or title preference. A fixed
    // allowance for text overestimates hundreds of cover-only rows.
    const mounted = [...windowRows.elementsCache.values()].filter((el) => el.isConnected)
    const sizes = mounted.map((el) => el.offsetHeight).sort((a, b) => a - b)
    const median = sizes[Math.floor(sizes.length / 2)]
    if (!median || median === rowHeight.current) return
    rowHeight.current = median
    windowRows.measure()
    mounted.forEach(windowRows.measureElement)
  }, [ready, geometry.width, columns, titles, windowRows])
  const card = (game: Game) => (
    <GameCard
      key={game.id}
      game={game}
      tab={tab}
      badges={badges ?? personal.badges}
      types={types ?? personal.types}
      caption={caption}
      onSelect={onSelect}
    />
  )
  return (
    <div ref={root} style={{ '--grid-count': columns } as CSSProperties}>
      {virtual ? (
        <div ref={windowRows.containerRef} style={{ position: 'relative' }}>
          {ready && windowRows.getVirtualItems().map((row) => (
            <div
              key={row.key}
              className={s.grid + ' ' + s.virtualRow}
              ref={windowRows.measureElement}
              data-index={row.index}
            >
              {list.slice(row.index * columns, (row.index + 1) * columns).map(card)}
            </div>
          ))}
        </div>
      ) : (
        <div className={s.grid}>{list.map(card)}</div>
      )}
    </div>
  )
}
