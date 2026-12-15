import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'

type Props = { label: string; current: string; className?: string; children: ReactNode }

export function SectionNav({ label, current, className, children }: Props) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const strip = ref.current
    const link = strip?.querySelector('[aria-current="page"]')
    if (!strip || !link) return

    // Keep deep links visible without scrolling the whole page on tab restoration.
    const reveal = () => {
      const item = link.getBoundingClientRect()
      const bounds = strip.getBoundingClientRect()
      if (item.left < bounds.left || item.right > bounds.right) {
        strip.scrollLeft += item.left - bounds.left + (item.width - bounds.width) / 2
      }
    }
    const observer = new ResizeObserver(reveal)
    observer.observe(strip)
    observer.observe(link)
    return () => observer.disconnect()
  }, [current])

  return (
    <nav ref={ref} data-segments aria-label={label} className={className}>
      {children}
    </nav>
  )
}
