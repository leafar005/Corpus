import { useEffect, useRef, useState, type MouseEvent } from 'react'
import firstWide from './cyberpunk-wide.webp'
import firstPortrait from './cyberpunk-portrait.webp'
import { SceneLayers } from './SceneLayers'
import s from './guest.module.css'

const portrait = '(max-aspect-ratio: 3/4)'

function LoginIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 8v-2a2 2 0 0 0 -2 -2h-7a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2 -2v-2" />
      <path d="M21 12h-13l3 -3" />
      <path d="M11 15l-3 -3" />
    </svg>
  )
}

export function GuestHome({ onLogin }: { onLogin?: (event: MouseEvent<HTMLAnchorElement>) => void }) {
  const [index, setIndex] = useState(0)
  const [slides, setSlides] = useState<string[]>()
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [hidden, setHidden] = useState(document.hidden)
  const [focused, setFocused] = useState(false)
  const [offscreen, setOffscreen] = useState(false)
  const [narrow, setNarrow] = useState(() => matchMedia(portrait).matches)
  const heroRef = useRef<HTMLElement>(null)

  useEffect(() => {
    document.title = 'Inicio · Corpus'
  }, [])

  useEffect(() => {
    const media = matchMedia(portrait)
    const update = () => setNarrow(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const update = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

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

  const stopped = paused || hidden || focused || offscreen
  const position = slides && slides.length > 0 ? index % slides.length : 0
  const source = position === 0 ? (narrow ? firstPortrait : firstWide) : slides?.[position]

  useEffect(() => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
    if (stopped || connection?.saveData) return
    let cancelled = false
    const timer = setTimeout(() => {
      void import('./guestSlides').then(({ guestExtraSlides }) => {
        if (cancelled) return
        setSlides(guestExtraSlides)
        const nextUrl = guestExtraSlides[(position + 1) % guestExtraSlides.length]
        if (nextUrl) {
          const preload = new Image()
          preload.fetchPriority = 'low'
          preload.src = nextUrl
        }
      })
    }, 7500)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [position, stopped])

  useEffect(() => {
    if (stopped) return
    const timer = setInterval(() => setIndex((i) => i + 1), 10000)
    return () => clearInterval(timer)
  }, [stopped])

  useEffect(() => {
    if (!index || slides) return
    let cancelled = false
    void import('./guestSlides').then(({ guestExtraSlides }) => {
      if (!cancelled) setSlides(guestExtraSlides)
    })
    return () => {
      cancelled = true
    }
  }, [index, slides])

  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setPaused(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  return (
    <main id="contenido" className={s.guest} data-top-art>
      <section
        ref={heroRef}
        className={s.hero}
        data-hero
        aria-label="Destacados"
        data-paused={stopped}
        onFocus={(e) => {
          setFocused(e.target.matches('a:focus-visible'))
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false)
        }}
      >
        <SceneLayers source={source} className={s.scene} />
        <span className={s.logo + ' wordmark'} role="img" aria-label="Corpus" />
        <div className={s.inner}>
          <div className={s.lead}>
            <h1>
              Comienza a registrar
              <br /> tus juegos <em>ahora</em>.
            </h1>
            <a className={s.primary} href="/cuenta/entrar" onClick={onLogin}>
              <LoginIcon />
              Iniciar sesión
            </a>
          </div>
        </div>
      </section>
    </main>
  )
}
