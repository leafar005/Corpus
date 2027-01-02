import { Component, createRef, type MouseEvent, type ReactNode } from 'react'
import type { Location } from 'react-router'
import { reduceMotion, slideEasing as easing } from '../ui/motion'
import { captureTab, mountSnapshot, slideTab, type TabSnapshot } from '../ui/tabSlide'
import { corpusTabs, tabForPath } from './navigation'
import type { BackPreviews } from './backPreviews'
import styles from './layout.module.css'

type Props = { location: Location; children: ReactNode; mobile: boolean; previews: BackPreviews }
type State = { feed: ReactNode; feedKey?: string; reader?: string }
type Origin = { key: string; href: string; strip?: string; scrollLeft?: number; index: number }
type Flight = { origin: Origin; opening: boolean; src: string; box: DOMRect }
type PageMotion = { page: 'forward' | 'back'; snapshot: NonNullable<TabSnapshot>; flight?: Flight }
type HeadingMotion = { heading: 'forward' | 'back'; keyboard: boolean; animate: boolean }
type Motion = { tab: 'next' | 'previous'; snapshot: TabSnapshot } | PageMotion | HeadingMotion | { flight: Flight } | { feedOffset: number }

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

function animateCover(stage: HTMLElement, flight: Flight, snapshot?: PageMotion['snapshot']) {
  const { origin, opening, src, box } = flight
  const target = opening ? stage.querySelector<HTMLElement>('[data-detail-cover]') : thumbnail(origin, true)
  if (!target) return
  const end = target.getBoundingClientRect()
  // The destination is already moving. Aim at its final position in the workspace.
  if (opening && snapshot) end.x -= stage.getBoundingClientRect().left - snapshot.box.left
  if (!visible(end)) return
  if (snapshot?.poster) snapshot.poster.style.visibility = 'hidden'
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
    if (snapshot?.poster) snapshot.poster.style.visibility = ''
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

// On entry the live page covers a stationary snapshot. On return the snapshot
// itself slides away, exposing the restored page without moving it.
function slidePage(stage: HTMLElement, { page, snapshot, flight }: PageMotion, release: () => void) {
  const layer = mountSnapshot(stage, snapshot)
  layer.dataset.pageLayer = page
  const opening = page === 'forward'
  if (opening) stage.dataset.pageEnter = ''
  const surface = opening ? stage : layer
  const slide = surface.animate([
    { transform: opening ? 'translateX(100%)' : 'translateX(0)' },
    { transform: opening ? 'translateX(0)' : 'translateX(100%)' },
  ], { id: 'page-' + page, duration: opening ? 320 : 275, easing, fill: 'both' })
  let stopCover: (() => void) | undefined
  // ScrollRestoration and virtual rows settle after the route commits.
  const frame = flight && requestAnimationFrame(() => { stopCover = animateCover(stage, flight, snapshot) })
  const stop = () => {
    if (frame !== undefined) cancelAnimationFrame(frame)
    stopCover?.()
    slide.onfinish = slide.oncancel = null
    slide.cancel()
    delete stage.dataset.pageEnter
    layer.remove()
    layer.replaceChildren()
    snapshot.releaseImages()
    window.removeEventListener('resize', stop)
    release()
  }
  slide.onfinish = slide.oncancel = stop
  window.addEventListener('resize', stop)
  return stop
}

// React calls getSnapshotBeforeUpdate while the outgoing route still exists.
// In particular this works for the system Back button, with no click to measure.
export class NavigationStage extends Component<Props, State, Motion | null> {
  state: State = { feed: null }
  // Retain exactly one parent, only for the reader opened from that feed.
  // Deep links, other tabs and a change of account never inherit this layer.
  static getDerivedStateFromProps({ location, children, mobile }: Props, state: State): State | null {
    if (mobile && /^\/actividad\/?$/.test(location.pathname)) return { feed: children, feedKey: location.key, reader: undefined }
    if (!state.feed) return null
    if (mobile && /^\/actividad\/(post|resena)\/[^/]+\/?$/.test(location.pathname) &&
      (!state.reader || state.reader === location.pathname)) {
      return { ...state, reader: location.pathname }
    }
    return { feed: null, feedKey: undefined, reader: undefined }
  }

  private stage = createRef<HTMLElement>()
  private feed = createRef<HTMLElement>()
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

  getSnapshotBeforeUpdate({ location: from }: Props, previous: State): Motion | null {
    const { location: to, mobile, previews } = this.props
    const stage = this.stage.current ?? this.feed.current
    if (from.key === to.key || !stage) return null
    this.stop?.()
    this.stop = undefined
    previews.finish()
    const index = window.history.state?.idx ?? 0
    const back = index < this.index
    const switching = to.state?.tabFrom === from.key
    if (mobile && !switching && index === this.index) previews.replace(from.key, to.key)
    if (stage.hasAttribute('data-back-swipe')) return null
    if (this.state.reader && !previous.reader) return { feedOffset: window.scrollY }
    // Leaving the reader for another page or tab unmounts its live parent.
    // Preserve its frozen viewport for the second step of the return.
    if (mobile && previous.reader && previous.feedKey && this.feed.current && !this.state.feed && !reduceMotion()) {
      previews.remember(this.feed.current, previous.feedKey, from.key)
    }
    const saved = mobile && !switching && index > this.index && !reduceMotion()
      ? previews.remember(stage, from.key, to.key) : undefined
    // Keep the profile copy detached while entering settings. Only the
    // heading moves unless the user actually drags the page back.
    const openingSettings = from.pathname === '/perfil' && to.pathname === '/ajustes'
    const returningToProfile = from.pathname === '/ajustes' && to.pathname === '/perfil'
    if ((openingSettings || returningToProfile) && matchMedia('(max-width: 799px)').matches) {
      return {
        heading: openingSettings ? 'forward' : 'back',
        keyboard: Boolean(stage.querySelector('a:focus-visible')),
        animate: typeof stage.animate === 'function' && !reduceMotion(),
      }
    }
    if (!stage.animate || reduceMotion()) return null
    const move = direction(from, to, back)
    if (!move) return null
    if (move === 'next' || move === 'previous') {
      return { tab: move, snapshot: captureTab(stage) }
    }
    const outgoing = this.origins.get(from.key)
    const incoming = this.picked?.href === window.location.href ? this.picked : this.origins.get(to.key)
    const opening = incoming?.key === from.key
    const origin = opening ? incoming : outgoing?.key === to.key ? outgoing : undefined
    const image = origin && (opening ? thumbnail(origin) : stage.querySelector<HTMLImageElement>('[data-detail-cover] img'))
    const box = image?.naturalWidth ? image.getBoundingClientRect() : null
    const flight = origin && image && box && visible(box)
      ? { origin, opening, box, src: image.currentSrc || image.src }
      : undefined
    // On a phone the cover provides the transition. Sliding the entire detail
    // view underneath it also repaints the banner and every offscreen row.
    if (flight && !flight.src.startsWith('blob:') && matchMedia('(max-width: 799px)').matches) {
      return { flight }
    }
    if (saved?.large) return null
    const snapshot = saved ?? captureTab(stage, flight ? image ?? undefined : undefined)
    return snapshot && { page: move, snapshot, flight }
  }

  componentDidUpdate(previous: Props, _: State, motion: Motion | null) {
    const { key } = this.props.location
    if (previous.mobile && !this.props.mobile) this.props.previews.clear()
    if (previous.location.key === key) return
    this.stop?.()
    this.stop = undefined
    const index = window.history.state?.idx ?? 0
    const stage = (this.stage.current ?? this.feed.current)!
    if (this.props.mobile && index < this.index && this.props.location.state?.tabFrom !== previous.location.key && !reduceMotion()) {
      this.props.previews.restore(stage, key, !motion)
    }
    this.index = index
    this.picked = undefined
    if (!motion) return
    if ('feedOffset' in motion) {
      const feed = this.feed.current!
      feed.scrollTop = motion.feedOffset
      if (reduceMotion() || !stage.animate) return
      feed.dataset.pageLayer = 'forward'
      stage.dataset.pageEnter = ''
      const animation = stage.animate([
        { transform: 'translateX(100%)' }, { transform: 'translateX(0)' },
      ], { id: 'page-forward', duration: 320, easing })
      const stop = () => {
        animation.onfinish = animation.oncancel = null
        animation.cancel()
        delete stage.dataset.pageEnter
        delete feed.dataset.pageLayer
        this.stop = undefined
      }
      this.stop = animation.onfinish = animation.oncancel = stop
      return
    }
    if ('heading' in motion) {
      if (motion.keyboard) {
        const selector = motion.heading === 'forward' ? '[data-page-bar] a' : 'a[href="/ajustes"]'
        const target = stage.querySelector<HTMLElement>(selector) ?? stage
        target.focus({ preventScroll: true })
      }
      if (!motion.animate) return
      const animation = stage.querySelector('h1')?.animate([
        { transform: motion.heading === 'forward' ? 'translateX(24px)' : 'translateX(-24px)', opacity: .7 },
        { transform: 'translateX(0)', opacity: 1 },
      ], { id: 'page-' + motion.heading, duration: 200, easing })
      if (animation) this.stop = () => animation.cancel()
      return
    }
    if ('tab' in motion) {
      this.stop = slideTab(stage, motion.snapshot, motion.tab === 'next', 'page-' + motion.tab)
      return
    }
    if (motion.flight?.opening) {
      this.origins.set(key, motion.flight.origin)
      if (this.origins.size > 32) this.origins.delete(this.origins.keys().next().value!)
    }
    if ('page' in motion) {
      this.stop = slidePage(stage, motion, () => { this.stop = undefined })
    } else {
      // Wait for ScrollRestoration and the virtual grid to commit the target.
      const frame = requestAnimationFrame(() => { this.stop = animateCover(stage, motion.flight) })
      this.stop = () => cancelAnimationFrame(frame)
    }
  }

  componentWillUnmount() {
    this.stop?.()
    this.props.previews.clear()
  }

  render() {
    const { feed, reader } = this.state
    const covered = !!reader
    return <>
      {feed && <main ref={this.feed} id={covered ? undefined : 'contenido'} tabIndex={-1}
        inert={covered} hidden={covered} aria-hidden={covered || undefined} data-feed-behind={covered || undefined}
        className={styles.stage} onClickCapture={this.capture}>
        {feed}
      </main>}
      {(!feed || covered) && <main ref={this.stage} id="contenido" tabIndex={-1} className={styles.stage} onClickCapture={this.capture}>
        {this.props.children}
      </main>}
    </>
  }
}
