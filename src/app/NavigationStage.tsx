import { Component, createRef, type MouseEvent, type ReactNode } from 'react'
import type { Location } from 'react-router'
import { reduceMotion, slideEasing as easing } from '../ui/motion'
import { captureTab, slideTab, type TabSnapshot } from '../ui/tabSlide'
import { corpusTabs, tabForPath } from './navigation'
import styles from './layout.module.css'

type Props = { location: Location; children: ReactNode }
type Origin = { key: string; href: string; strip?: string; scrollLeft?: number; index: number }
type Flight = { origin: Origin; opening: boolean; src: string; box: DOMRect }
type Motion = 'forward' | 'back' | { tab: 'next' | 'previous'; snapshot: TabSnapshot } | Flight

function direction(from: Location, to: Location, back: boolean) {
  const a = from.pathname
  const b = to.pathname
  if (a === b) {
    // Filters, search, hash changes and review dialogs stay in place.
    const isSubpage = (search: string) => {
      const params = new URLSearchParams(search)
      return params.has('seccion') || params.has('coleccion') || params.has('juego') || params.get('vista') === 'editar'
    }
    const child = isSubpage(to.search)
    if (isSubpage(from.search) === child) return null
    return child ? 'forward' : 'back'
  }
  const startTab = tabForPath(a)
  const endTab = tabForPath(b)
  // The mobile bar can restore a nested page, such as a game left open in Explore.
  const viaTab = to.state?.tabFrom === from.key || from.state?.tabFrom === to.key
  if (startTab && endTab && startTab !== endTab && (b === endTab || viaTab)) {
    const index = (name: string) => corpusTabs.findIndex(tab => tab.path === name)
    return index(startTab) < index(endTab) ? 'next' : 'previous'
  }
  if (back || b === endTab || a.startsWith(b + '/') || (a === '/informacion' && b === '/ajustes')) return 'back'
  return 'forward'
}

function covers(href: string, strip?: string) {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>('a[data-game-cover]'))
    .filter(link => link.href === href && link.closest<HTMLElement>('[data-carousel]')?.dataset.carousel === strip)
}

function thumbnail(origin: Origin, restore = false) {
  const link = covers(origin.href, origin.strip)[origin.index]
  const strip = link?.closest<HTMLElement>('[data-carousel]')
  if (restore && strip && origin.scrollLeft !== undefined) strip.scrollLeft = origin.scrollLeft
  return link?.querySelector('img')
}

function visible(box: DOMRect) {
  return box.width > 0 && box.height > 0 && box.right > 0 && box.bottom > 0 &&
    box.top < innerHeight && box.left < innerWidth
}

function animateCover(stage: HTMLElement, flight: Flight) {
  const { origin, opening, src, box } = flight
  const target = opening ? stage.querySelector<HTMLElement>('[data-detail-cover]') : thumbnail(origin, true)
  if (!target) return
  const end = target.getBoundingClientRect()
  if (!visible(end)) return
  const image = new Image()
  image.src = src
  image.alt = ''
  image.className = styles.movingCover!
  image.setAttribute('aria-hidden', 'true')
  Object.assign(image.style, {
    left: end.left + 'px', top: end.top + 'px', width: end.width + 'px', height: end.height + 'px',
  })
  document.body.append(image)
  // The pending slot can be replaced by the real gallery during the flight.
  const card = target.closest<HTMLElement>('[data-game-cover]')
  if (opening) stage.dataset.coverFlight = ''
  else if (card) card.dataset.coverTarget = ''
  const move = image.animate([
    { transform: `translate(${box.left - end.left}px,${box.top - end.top}px) scale(${box.width / end.width},${box.height / end.height})` },
    { transform: 'none' },
  ], { id: 'game-cover', easing, duration: opening ? 320 : 275 })
  const finish = () => {
    move.onfinish = null
    move.oncancel = null
    image.remove()
    delete stage.dataset.coverFlight
    if (card) delete card.dataset.coverTarget
    move.cancel()
    window.removeEventListener('scroll', finish)
    window.removeEventListener('resize', finish)
  }
  move.onfinish = finish
  move.oncancel = finish
  window.addEventListener('scroll', finish, { passive: true })
  window.addEventListener('resize', finish)
  return finish
}

// React calls getSnapshotBeforeUpdate while the outgoing route still exists.
// In particular this works for the system Back button, with no click to measure.
export class NavigationStage extends Component<Props, object, Motion | null> {
  private stage = createRef<HTMLElement>()
  private index = window.history.state?.idx ?? 0
  private picked?: Origin
  private origins = new Map<string, Origin>()
  private stop?: () => void

  private capture = (event: MouseEvent) => {
    this.picked = undefined
    if (event.button || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-game-cover]')
    if (!link || reduceMotion()) return
    const strip = link.closest<HTMLElement>('[data-carousel]')
    this.picked = {
      key: this.props.location.key, href: link.href, strip: strip?.dataset.carousel,
      scrollLeft: strip?.scrollLeft, index: covers(link.href, strip?.dataset.carousel).indexOf(link),
    }
  }

  getSnapshotBeforeUpdate({ location: from }: Props): Motion | null {
    const to = this.props.location
    if (from.key === to.key || !this.stage.current?.animate || reduceMotion()) return null
    const outgoing = this.origins.get(from.key)
    const incoming = this.picked?.href === window.location.href ? this.picked : this.origins.get(to.key)
    const opening = incoming?.key === from.key
    const origin = opening ? incoming : outgoing?.key === to.key ? outgoing : undefined
    if (origin) {
      const image = opening ? thumbnail(origin) : this.stage.current.querySelector<HTMLImageElement>('[data-detail-cover] img')
      if (image?.naturalWidth) {
        const box = image.getBoundingClientRect()
        if (visible(box)) return { origin, opening, box, src: image.currentSrc || image.src }
      }
    }
    const move = direction(from, to, window.history.state?.idx < this.index)
    if (move === 'next' || move === 'previous') {
      this.stop?.()
      return { tab: move, snapshot: captureTab(this.stage.current) }
    }
    return move
  }

  componentDidUpdate(previous: Props, _: object, motion: Motion | null) {
    const { key } = this.props.location
    if (previous.location.key === key) return
    this.stop?.()
    this.stop = undefined
    this.index = window.history.state?.idx ?? 0
    this.picked = undefined
    if (!motion) return
    const stage = this.stage.current!
    if (typeof motion === 'object') {
      if ('tab' in motion) {
        this.stop = slideTab(stage, motion.snapshot, motion.tab === 'next', 'page-' + motion.tab)
        return
      }
      if (motion.opening) {
        this.origins.set(key, motion.origin)
        if (this.origins.size > 32) this.origins.delete(this.origins.keys().next().value!)
      }
      // ScrollRestoration and virtual rows settle after the route commits.
      const frame = requestAnimationFrame(() => { this.stop = animateCover(stage, motion) })
      this.stop = () => cancelAnimationFrame(frame)
      return
    }
    const offset = (motion === 'back' ? -1 : 1) * (innerWidth < 800 ? 55 : 12)
    const slide = stage.animate([
      { transform: 'translateX(' + offset + '%)' },
      { transform: 'translateX(0)' },
    ], { id: 'page-' + motion, duration: 275, easing })
    this.stop = () => slide.cancel()
  }

  componentWillUnmount() {
    this.stop?.()
  }

  render() {
    return <main ref={this.stage} id="contenido" tabIndex={-1} className={styles.stage} onClickCapture={this.capture}>
      {this.props.children}
    </main>
  }
}
