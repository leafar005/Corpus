import { Component, createRef, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { reduceMotion } from './motion'
import { captureTab, slideTab, type TabSnapshot } from './tabSlide'

type Props = { label: string; current: string; className?: string; children: ReactNode }

type PanelProps = Omit<Props, 'label'> & { order: string[] }
type PanelSnapshot = { y: number; slide: TabSnapshot } | null

// A selector click keeps the current viewport. Back/Forward may still restore
// the position of that exact history entry.
export function SectionLink(props: LinkProps) {
  return <Link {...props} preventScrollReset state={{ sectionSwitch: true }} />
}

export class SectionPanel extends Component<PanelProps, object, PanelSnapshot> {
  private panel = createRef<HTMLDivElement>()
  private stop?: () => void

  getSnapshotBeforeUpdate(previous: PanelProps) {
    const panel = this.panel.current
    if (previous.current === this.props.current || !panel) return null
    this.stop?.()
    const y = window.scrollY
    const snapshot = typeof panel.animate === 'function' && !reduceMotion() && !panel.closest('[data-back-swipe]')
      ? captureTab(panel) : null
    // Reserve the visible part of the old panel before React removes its rows.
    // Otherwise a short or still-loading section clamps the window's scroll.
    const top = snapshot?.box.top ?? panel.getBoundingClientRect().top
    if (snapshot && panel.hasAttribute('data-reserved')) {
      // The outgoing layer has its own scroll container. Freeze the visible
      // offset of a short section before it loses its sticky positioning.
      snapshot.copy.style.paddingTop = panel.firstElementChild!.getBoundingClientRect().top - top + 'px'
      snapshot.copy.style.minHeight = snapshot.box.height + 'px'
    }
    panel.style.minHeight = y > 0 ? Math.max(0, innerHeight - top) + 'px' : ''
    const bar = panel.previousElementSibling
    const pinned = !!bar?.hasAttribute('data-pinned')
    panel.toggleAttribute('data-reserved', pinned)
    if (pinned) {
      const gap = parseFloat(getComputedStyle(panel.parentElement!).rowGap) || 0
      panel.style.setProperty('--section-gap', gap + 'px')
    } else panel.style.removeProperty('--section-gap')
    return { y, slide: snapshot }
  }

  componentDidUpdate(previous: PanelProps, _: object, snapshot: PanelSnapshot) {
    if (!snapshot) return
    // WebKit can move the viewport while replacing a long list, even with
    // enough space reserved. Restore it before paint and router restoration.
    if (window.scrollY !== snapshot.y) window.scrollTo(0, snapshot.y)
    if (!snapshot.slide) return
    const right = previous.order.indexOf(previous.current) < this.props.order.indexOf(this.props.current)
    this.stop = slideTab(this.panel.current!, snapshot.slide, right, 'section-slide')
  }

  componentWillUnmount() {
    this.stop?.()
  }

  render() {
    return (
      <div ref={this.panel} data-section-panel>
        <div className={this.props.className} data-section-body>{this.props.children}</div>
      </div>
    )
  }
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
