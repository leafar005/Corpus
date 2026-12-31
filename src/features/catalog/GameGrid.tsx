import { desktopColumns } from '../../ui/gridColumns'
import { memo, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { windowOffset } from '../../ui/windowOffset'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { CoverLink } from '../../ui/CoverLink'
import { Bone } from '../../ui/Skeleton'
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
  showStatus?: boolean
  loadingMore?: boolean
}
// Scrolling changes the visible rows, but most cards stay in the same row.
const GameCard = memo(function GameCard({
  game,
  eager,
  tab,
  badges,
  types,
  caption,
  onSelect,
  showStatus = false,
}: Omit<Props, 'list' | 'loadingMore'> & { game: Game; tab: string; eager: boolean }) {
  const badge = badges?.get(game.id)
  const status = badge && (statusLabels[badge.status] || badge.status)
  const type = types?.get(game.id)
  // Use the status as the empty cover itself, without drawing a second gamepad.
  const placeholder = showStatus && !game.cover && !badge?.rating && (!type || type === 'none') && statusOf(badge?.status)
  const contents = (
    <>
      <span className={s.frame}>
        <Art
          src={game.cover}
          lazy={!eager}
          className={s.cover}
          placeholder={placeholder ? statusIcons[placeholder] : undefined}
        />
        {(!placeholder || !!game.category) && (
          <CoverMarks
            category={game.category}
            badge={placeholder ? undefined : badge}
            type={type}
            showStatus={showStatus}
          />
        )}
      </span>
      <strong data-cover-title={game.cover ? '' : undefined}>{game.title}</strong>
      {showStatus && badge && (
        <small data-cover-title="" className={s.gameStatus}>
          {status}
          {badge.rating !== undefined && <span className="srOnly">{' · ' + badge.rating}</span>}
        </small>
      )}
      {caption && (
        <span data-cover-title="" className={s.caption}>
          {caption(game)}
        </span>
      )}
    </>
  )
  return onSelect ? (
    <div className={s.pick}>
      <button
        type="button"
        aria-label={game.title}
        className={s.game}
        style={{ background: 'none', border: 0, padding: 0, textAlign: 'start', font: 'inherit' }}
        onClick={() => onSelect(game)}
      >
        {contents}
        <span
          aria-hidden="true"
          style={{
            display: 'grid',
            placeItems: 'center',
            background: 'var(--control)',
            borderRadius: 'var(--small)',
            minHeight: 44,
            fontSize: '0.86rem',
            width: '100%',
            marginTop: '0.17rem',
          }}
        >
          Seleccionar
        </span>
      </button>
    </div>
  ) : (
    <CoverLink cover={game.cover} title={game.title} to={tab + '/' + game.id} className={s.game}>
      {contents}
    </CoverLink>
  )
})

export function GameGrid({ list, badges, types, onSelect, caption, showStatus = false, loadingMore = false }: Props) {
  const personal = useCoverMarks(!badges)
  const tab = useCatalogTab()
  const mobile = useCatalogSettings().mobile_grid_columns
  const titles = useAccount().titles.visible
  const root = useRef<HTMLDivElement>(null)
  const rowHeight = useRef(0)
  const [geometry, setGeometry] = useState({ width: 0, top: 0 })
  const columns = desktopColumns(geometry.width) ?? mobile
  const virtual = list.length >= 35
  const ready = virtual && geometry.width > 0
  const remainder = list.length % columns
  const skeletonCount = loadingMore ? (remainder === 0 ? 0 : columns - remainder) + columns : 0
  const total = list.length + skeletonCount
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const measure = () => {
      const bounds = el.getBoundingClientRect()
      const top = virtual ? Math.round(window.scrollY + bounds.top) : 0
      setGeometry((old) =>
        old.width === bounds.width && old.top === top ? old : { width: bounds.width, top },
      )
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    if (virtual) observer.observe(document.body)
    measure()
    return () => observer.disconnect()
  }, [virtual])
  const windowRows = useWindowVirtualizer<HTMLDivElement>({
    observeElementOffset: windowOffset,
    // Reserve the scroll range on the first commit. The router restores the
    // previous offset before the width measurement can cause another render.
    count: virtual ? Math.ceil(total / columns) : 0,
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
  const hasCaption = Boolean(caption)
  const hasSelect = Boolean(onSelect)
  useLayoutEffect(() => {
    rowHeight.current = 0
  }, [geometry.width, columns, titles, hasCaption, hasSelect])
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
  }, [ready, geometry.width, columns, titles, hasCaption, hasSelect, windowRows])
  const card = (game: Game, index: number) => (
    <GameCard
      key={game.id}
      eager={index < columns}
      game={game}
      tab={tab}
      badges={badges ?? personal.badges}
      types={types ?? personal.types}
      caption={caption}
      onSelect={onSelect}
      showStatus={showStatus}
    />
  )
  const skeletonCard = (index: number) => (
    <div key={'skeleton-' + index} aria-hidden="true" data-skeleton-card="" className={onSelect ? s.pick : s.game}>
      <i className={s.coverBone} />
      {titles && <Bone width="72%" height="0.92rem" />}
      {onSelect && <Bone width="100%" height="44px" />}
    </div>
  )
  return (
    <div ref={root} style={{ '--grid-count': columns } as CSSProperties}>
      {loadingMore && <span role="status" aria-busy="true" data-skeleton="more" className="srOnly">Cargando…</span>}
      {virtual ? (
        <div ref={windowRows.containerRef} style={{ position: 'relative' }}>
          {ready && windowRows.getVirtualItems().map((row) => {
            const start = row.index * columns
            const end = Math.min(total, start + columns)
            return (
              <div
                key={row.key}
                className={s.grid + ' ' + s.virtualRow}
                ref={windowRows.measureElement}
                data-index={row.index}
              >
                {Array.from({ length: end - start }, (_, offset) => {
                  const idx = start + offset
                  return idx < list.length ? card(list[idx]!, idx) : skeletonCard(idx)
                })}
              </div>
            )
          })}
        </div>
      ) : (
        <div className={s.grid}>
          {list.map(card)}
          {Array.from({ length: skeletonCount }, (_, i) => skeletonCard(list.length + i))}
        </div>
      )}
    </div>
  )
}
