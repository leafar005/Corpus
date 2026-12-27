import { Component, createRef, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { reduceMotion } from './motion'
import { captureTab, slideTab, type TabSnapshot } from './tabSlide'

type Props = { label: string; current: string; className?: string; children: ReactNode }

type PanelProps = Omit<Props, 'label'> & { order: string[] }

export class SectionPanel extends Component<PanelProps, object, TabSnapshot> {
  private panel = createRef<HTMLDivElement>()
  private stop?: () => void

  getSnapshotBeforeUpdate(previous: PanelProps) {
    if (previous.current === this.props.current || !this.panel.current?.animate || reduceMotion()) return null
    this.stop?.()
    return captureTab(this.panel.current)
  }

  componentDidUpdate(previous: PanelProps, _: object, snapshot: TabSnapshot) {
    if (!snapshot) return
    const right = previous.order.indexOf(previous.current) < this.props.order.indexOf(this.props.current)
    this.stop = slideTab(this.panel.current!, snapshot, right, 'section-slide')
  }

  componentWillUnmount() {
    this.stop?.()
  }

  render() {
    return <div ref={this.panel} className={this.props.className} data-section-panel>{this.props.children}</div>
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
