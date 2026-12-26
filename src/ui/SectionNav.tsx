import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { reduceMotion, slideEasing } from './motion'

type Props = { label: string; current: string; className?: string; children: ReactNode }

// Animate only the new panel. Retaining the outgoing tree would leave two
// virtual lists observing window scroll and two sets of focusable controls.
export function SectionPanel({ current, order, children, className }: Omit<Props, 'label'> & { order: string[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const offset = order.indexOf(current)
  const previous = useRef({ current, offset })
  useLayoutEffect(() => {
    const panel = ref.current
    const last = previous.current
    previous.current = { current, offset }
    if (last.current === current || !panel?.animate || reduceMotion()) return
    // The incoming panel travels from the opposite side towards the selected tab.
    const direction = last.offset < offset ? -1 : 1
    const distance = Math.min(innerWidth * .5, 192) * direction
    const slide = panel.animate(
      [{ transform: 'translateX(' + distance + 'px)', opacity: .15 }, { transform: 'translateX(0)', opacity: 1 }],
      { id: 'section-slide', duration: 260, easing: slideEasing },
    )
    return () => slide.cancel()
  }, [current, offset])
  return <div ref={ref} className={className} data-section-panel>{children}</div>
}

export function useTabIndicator(current: string | undefined) {
  const ref = useRef<HTMLElement>(null)
  const previous = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const strip = ref.current
    const link = strip?.querySelector<HTMLElement>('[aria-current="page"]') ?? null
    const from = previous.current
    previous.current = link
    if (!strip || !link || !from || from === link || !strip.contains(from) || !link.offsetWidth) return
    link.style.setProperty('--from-x', from.offsetLeft - link.offsetLeft + 'px')
    link.style.setProperty('--from-scale', String(from.offsetWidth / link.offsetWidth))
    return () => {
      link.style.removeProperty('--from-x')
      link.style.removeProperty('--from-scale')
    }
  }, [current])
  return ref
}

export function SectionNav({ label, current, className, children }: Props) {
  const ref = useTabIndicator(current)
  useLayoutEffect(() => {
    const strip = ref.current
    const link = strip?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!strip || !link) return

    // Keep deep links visible without scrolling the whole page on tab restoration.
    const reveal = () => {
      const item = link.getBoundingClientRect()
      const bounds = strip.getBoundingClientRect()
      if (item.left < bounds.left || item.right > bounds.right) {
        strip.scrollLeft += item.left - bounds.left + (item.width - bounds.width) / 2
      }
    }
    // The active link can resize while the font loads. Observe its container
    // and measure once more after the text settles, outside the resize cycle.
    const observer = new ResizeObserver(reveal)
    observer.observe(strip)
    let active = true
    void document.fonts.ready.then(() => {
      if (active) reveal()
    })
    return () => {
      active = false
      observer.disconnect()
    }
  }, [current, ref])

  return (
    <nav ref={ref} data-segments aria-label={label} className={className}>
      {children}
    </nav>
  )
}
