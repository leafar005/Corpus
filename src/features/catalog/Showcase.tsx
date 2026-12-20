import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { IconChevronRight, IconCompass, IconEdit, IconLogin } from '@tabler/icons-react'
import type { playing, playingScenes } from './homeRepository'
import firstWide from './cyberpunk-wide.webp'
import firstPortrait from './cyberpunk-portrait.webp'
import s from './home.module.css'

const assets = import.meta.glob<string>(
  ['../../../assets/guest_showcase/*.jpg', '!../../../assets/guest_showcase/cyberpunk01.jpg'],
  { eager: true, import: 'default', query: '?url' },
)
const slides = ['01', '02', '03']
  .flatMap((index) =>
    ['cyberpunk', 'rdr2', 'eldenring', 'tlou2', 'ghostoftsushima', 'deathstranding', 'godofwar'].map(
      (name) =>
        name === 'cyberpunk' && index === '01'
          ? firstWide
          : assets['../../../assets/guest_showcase/' + name + index + '.jpg'],
    ),
  )
  .filter((url): url is string => Boolean(url))

type Playing = Awaited<ReturnType<typeof playing>>
type Scenes = Awaited<ReturnType<typeof playingScenes>>
const portrait = '(max-aspect-ratio: 3/4)'

export function Showcase({ library, scenes }: { library?: Playing; scenes?: Scenes }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [hidden, setHidden] = useState(document.hidden)
  const [focused, setFocused] = useState(false)
  // Select before assigning src. WebKit starts loading the fallback of a
  // dynamically mounted picture before it sees the matching source.
  const [narrow, setNarrow] = useState(() => matchMedia(portrait).matches)
  useEffect(() => {
    if (library) return
    const media = matchMedia(portrait)
    const update = () => setNarrow(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [library])
  const count = library ? library.list.length : slides.length
  const position = index % Math.max(1, count)
  const game = library?.list[position]
  const sceneAt = (i: number) => {
    const item = library?.list[i]
    if (item) return scenes?.get(item.id)
    const slide = i === 0 && narrow ? firstPortrait : slides[i]
    return slide ? [slide] : undefined
  }
  const image = sceneAt(position)
  const next = count > 1 ? sceneAt((position + 1) % count)?.[0] : undefined
  const stopped = paused || hidden || focused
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
    if (library || paused || hidden || focused || count < 2) return
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), 10000)
    return () => clearInterval(timer)
  }, [library, paused, hidden, focused, count])
  const move = (delta: number) => setIndex((position + delta + count) % count)
  function navigate(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowRight') move(1)
    if (event.key === 'ArrowLeft') move(-1)
  }
  return (
    <section
      className={s.hero}
      data-hero
      aria-label="Destacados"
      data-paused={stopped}
      onFocus={(e) => setFocused(e.target.tagName === 'A')}
      onBlur={() => setFocused(false)}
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
      <div className={s.inner}>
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
                  <h2>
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
          <Link className={s.poster} to={url} aria-label={'Abrir ' + game.title}>
            <img
              key={game.cover}
              fetchPriority="high"
              src={game.cover}
              alt=""
              onError={(e) => {
                e.currentTarget.hidden = true
              }}
            />
          </Link>
        )}
      </div>
    </section>
  )
}

// The last decoded image stays underneath while the new scene fades in.
function Scene({ images }: { images?: string[] }) {
  const [shown, setShown] = useState<string>()
  const [failed, setFailed] = useState(() => new Set<string>())
  const source = images?.find((url) => !failed.has(url))
  return (
    <>
      {source && shown && shown !== source && (
        <img src={shown} key={shown} alt="" className={s.scene} data-prev />
      )}
      {source && (
        <img
          key={source}
          src={source}
          alt=""
          fetchPriority="high"
          className={s.scene}
          onError={(e) => {
            setFailed((previous) => new Set(previous).add(source))
            e.currentTarget.hidden = true
          }}
          onLoad={(e) => {
            e.currentTarget.dataset.ready = 'true'
            if (matchMedia('(prefers-reduced-motion: reduce)').matches) setShown(source)
          }}
          onAnimationEnd={(e) => {
            if (e.elapsedTime < 1) setShown(source)
          }}
        />
      )}
    </>
  )
}

export function GuestHome() {
  useEffect(() => { document.title = 'Inicio · Corpus' }, [])
  return (
    <main id="contenido" className={s.guest} data-top-art>
      <Showcase />
    </main>
  )
}
