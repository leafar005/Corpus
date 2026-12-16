import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'

type Props = { label: string; current: string; className?: string; children: ReactNode }

export function SectionNav({ label, current, className, children }: Props) {
  const ref = useRef<HTMLElement>(null)
  const previous = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const strip = ref.current
    const link = strip?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!strip || !link) return

    // Animate the selection behind the links, leaving the labels and hit areas still.
    const from = previous.current
    previous.current = link
    if (from && from !== link && strip.contains(from) && link.offsetWidth) {
      link.style.setProperty('--from-x', from.offsetLeft - link.offsetLeft + 'px')
      link.style.setProperty('--from-scale', String(from.offsetWidth / link.offsetWidth))
    }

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
      link.style.removeProperty('--from-x')
      link.style.removeProperty('--from-scale')
    }
  }, [current])

  return (
    <nav ref={ref} data-segments aria-label={label} className={className}>
      {children}
    </nav>
  )
}
