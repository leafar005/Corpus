import { useEffect, useRef, useState } from 'react'
import { reduceMotion } from '../../ui/motion'
import { Link } from 'react-router'
import { CoverLink } from '../../ui/CoverLink'
import { IconChevronRight, IconCompass, IconEdit, IconLogin } from '@tabler/icons-react'
import type { playing, playingScenes } from './homeRepository'
import { igdbImageSize } from './model'
import firstWide from './cyberpunk-wide.webp'
import firstPortrait from './cyberpunk-portrait.webp'
import { SceneLayers } from './SceneLayers'
import s from './home.module.css'

export { GuestHome } from './GuestHome'

type Playing = Awaited<ReturnType<typeof playing>>
type Scenes = Awaited<ReturnType<typeof playingScenes>>
const portrait = '(max-aspect-ratio: 3/4)'
// The home query survives a round trip to a detail. Keep the corresponding
// slide with that query so a different user's carousel always starts fresh.
const selectedSlides = new WeakMap<Playing, number>()

export function Showcase({ library, scenes }: { library?: Playing; scenes?: Scenes }) {
  const [index, setIndex] = useState(() => library ? selectedSlides.get(library) ?? 0 : 0)
  const [slides, setSlides] = useState<string[]>()
  const [paused, setPaused] = useState(reduceMotion)
  const [hidden, setHidden] = useState(document.hidden)
  const [focused, setFocused] = useState(false)
  const [offscreen, setOffscreen] = useState(false)
  const [scrolling, setScrolling] = useState(false)
  const heroRef = useRef<HTMLElement>(null)
  const useSlides = !library || library.list.length === 0
  // Select before assigning src. WebKit starts loading the fallback of a
  // dynamically mounted picture before it sees the matching source.
  const [narrow, setNarrow] = useState(() => matchMedia(portrait).matches)
  useEffect(() => {
    if (!useSlides) return
    const media = matchMedia(portrait)
    const update = () => setNarrow(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [useSlides])
  useEffect(() => {
    const el = heroRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => setOffscreen(!(entries[0]?.isIntersecting ?? true)),
      { threshold: 0 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    let timer: number | undefined
    let previous = window.scrollY
    const scroll = () => {
      if (previous === window.scrollY) return
      previous = window.scrollY
      // Only render at the edges of a gesture, including inertial scrolling.
      if (timer === undefined) setScrolling(true)
      else clearTimeout(timer)
      timer = window.setTimeout(() => {
        timer = undefined
        setScrolling(false)
      }, 150)
    }
    window.addEventListener('scroll', scroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', scroll)
      clearTimeout(timer)
    }
  }, [])
  useEffect(() => {
    if (!useSlides || slides) return
    let cancelled = false
    void import('./guestSlides').then(({ guestExtraSlides }) => {
      if (!cancelled) setSlides(guestExtraSlides)
    })
    return () => {
      cancelled = true
    }
  }, [useSlides, slides])
  const count = useSlides ? (slides?.length ?? 1) : library.list.length
  const position = index % Math.max(1, count)
  const game = library?.list[position]
  const sceneAt = (i: number) => {
    const item = library?.list[i]
    if (item) return scenes?.get(item.id)
    const slide = i === 0 && narrow ? firstPortrait : i === 0 ? firstWide : slides?.[i]
    return slide ? [slide] : undefined
  }
  const image = sceneAt(position)
  const next = count > 1 ? sceneAt((position + 1) % count)?.[0] : undefined
  const stopped = paused || hidden || focused || offscreen || scrolling
  useEffect(() => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
    if (!next || stopped || connection?.saveData) return
    // Warm the next frame near the end of the ten-second slide, after first paint.
    const timer = setTimeout(() => {
      const preload = new Image()
      preload.fetchPriority = 'low'
      preload.src = next
    }, 7500)
    return () => clearTimeout(timer)
  }, [next, stopped])
  const url = game ? '/inicio/' + game.id : '/inicio'
  useEffect(() => {
    const update = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  useEffect(() => {
    if (library || stopped || count < 2) return
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), 10000)
    return () => clearInterval(timer)
  }, [library, stopped, count])
  const move = (delta: number) => setIndex((position + delta + count) % count)
  function navigate(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowRight') move(1)
    if (event.key === 'ArrowLeft') move(-1)
  }
  return (
    <section
      ref={heroRef}
      className={s.hero}
      data-hero
      aria-label="Destacados"
      data-paused={stopped}
      onPointerDownCapture={() => setFocused(false)}
      onFocus={(e) => {
        setFocused(e.target.matches('a:focus-visible'))
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false)
      }}
    >
      <Scene images={image} />
      {!library && <span className={s.logo + ' wordmark'} role="img" aria-label="Corpus" />}
      {library && count > 1 && (
        <>
          <div
            className={s.progress}
            key={position}
            aria-label={'Destacado ' + (position + 1) + ' de ' + count}
            role="img"
          >
            {Array.from({ length: count }, (_, i) => (
              <span key={i}>
                <i
                  data-phase={i === position ? 'active' : i < position ? 'done' : 'waiting'}
                  onAnimationEnd={i === position ? () => move(1) : undefined}
                />
              </span>
            ))}
          </div>
          <button
            type="button"
            className={s.half}
            onKeyDown={navigate}
            aria-label="Imagen anterior"
            onClick={() => move(-1)}
          />
          <button
            type="button"
            className={s.half}
            onKeyDown={navigate}
            aria-label="Imagen siguiente"
            onClick={() => move(1)}
          />
          <button type="button" className={s.pause} onClick={() => setPaused((v) => !v)}>
            {paused ? 'Reanudar' : 'Pausar'}
          </button>
        </>
      )}
      <div className={s.inner} data-playing={Boolean(library && game) || undefined}>
        <div className={s.lead}>
          {library ? (
            <>
              <p className={s.welcome}>
                Bienvenido
                {library.name && (
                  <>
                    , <strong>{library.name}</strong>
                  </>
                )}
              </p>
              {game ? (
                <>
                  <span className={s.now}>Jugando actualmente</span>
                  <h2 className={s.gameTitle}>
                    <Link to={url}>{game.title}</Link>
                  </h2>
                  <div className={s.actions}>
                    {game.id > 0 && (
                      <Link className={s.primary} to={url + '?editar=actual'}>
                        <IconEdit size={19} aria-hidden />
                        Editar reseña
                      </Link>
                    )}
                    <Link className={s.secondary} to={url}>
                      Ver ficha
                      <IconChevronRight size={17} aria-hidden />
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <h2>No tienes juegos en curso.</h2>
                  <Link className={s.primary} to="/buscar">
                    <IconCompass size={20} aria-hidden />
                    Explorar juegos
                  </Link>
                </>
              )}
            </>
          ) : (
            <>
              <h1>
                Comienza a registrar
                <br /> tus juegos <em>ahora</em>.
              </h1>
              <Link className={s.primary} to="/cuenta/entrar">
                <IconLogin size={20} aria-hidden />
                Iniciar sesión
              </Link>
            </>
          )}
        </div>
        {game?.cover && (
          <CoverLink cover={game.cover} className={s.poster} to={url} aria-label={'Abrir ' + game.title}
            onClick={() => { if (library) selectedSlides.set(library, position) }}>
            <img
              key={game.cover}
              fetchPriority="high"
              src={igdbImageSize(game.cover, 'original')}
              alt=""
              onError={(e) => {
                if (e.currentTarget.src !== game.cover) e.currentTarget.src = game.cover
                else e.currentTarget.hidden = true
              }}
            />
          </CoverLink>
        )}
      </div>
    </section>
  )
}

// The last decoded image stays underneath while the new scene fades in.
function Scene({ images }: { images?: string[] }) {
  const [failed, setFailed] = useState(() => new Set<string>())
  const source = images?.find((url) => !failed.has(url))
  return <SceneLayers source={source} className={s.scene}
    onError={(url) => setFailed((previous) => new Set(previous).add(url))} />
}
