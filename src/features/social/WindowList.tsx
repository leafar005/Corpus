import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { windowOffset } from '../../ui/windowOffset'
import { defaultRangeExtractor, useWindowVirtualizer } from '@tanstack/react-virtual'
import s from './social.module.css'

type Props<T> = {
  items: T[]
  id: (item: T) => string
  estimate: number
  focusId?: string
  paused?: boolean
  children: (item: T) => ReactNode
}
export function WindowList<T>(props: Props<T>) {
  if (props.items.length < 45) return <>{props.items.map(props.children)}</>
  return <LongList {...props} />
}
function LongList<T>({ items, id, estimate, children, focusId, paused }: Props<T>) {
  const root = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)
  const [focused, setFocused] = useState('')
  const frozen = useRef(paused)
  useLayoutEffect(() => {
    frozen.current = paused
    if (paused) return
    const measure = () => setTop(Math.round(root.current!.getBoundingClientRect().top + window.scrollY))
    const observer = new ResizeObserver(measure)
    observer.observe(document.body)
    observer.observe(root.current!)
    measure()
    return () => observer.disconnect()
  }, [paused])
  const linked = focusId ? items.findIndex((item) => id(item) === focusId) : -1
  const active = focused ? items.findIndex((item) => id(item) === focused) : -1
  const rows = useWindowVirtualizer({
    // A covered feed keeps its measured rows. Scroll events now come from
    // the reader, and must not recycle images behind it.
    observeElementOffset: (instance, update) => windowOffset(instance, (offset, scrolling) => {
      if (!frozen.current) update(offset, scrolling)
    }),
    count: items.length,
    estimateSize: () => estimate,
    getItemKey: (i) => id(items[i]!),
    overscan: 5,
    scrollMargin: top,
    // Keep the deep link and the focused keyboard control mounted, even outside the viewport.
    rangeExtractor: (range) =>
      [...new Set([...defaultRangeExtractor(range), linked, active])].filter((i) => i >= 0).sort((a, b) => a - b),
  })
  return (
    <div ref={root} style={{ height: rows.getTotalSize(), position: 'relative' }}>
      {rows.getVirtualItems().map((row) => (
        <div
          key={row.key}
          className={s.virtual}
          ref={rows.measureElement}
          data-index={row.index}
          onFocusCapture={() => setFocused(String(row.key))}
          onBlurCapture={() => setFocused('')}
          style={{ transform: 'translateY(' + (row.start - top) + 'px)' }}
        >
          {children(items[row.index]!)}
        </div>
      ))}
    </div>
  )
}
