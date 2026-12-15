import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  IconChevronLeft,
  IconChevronRight,
  IconCompass,
  IconEdit,
  IconLogin,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
} from '@tabler/icons-react'
import { Read, useRead } from './CatalogUI'
import { playing } from './homeRepository'
import s from './home.module.css'

const assets = import.meta.glob<string>('../../../assets/guest_showcase/*.jpg', {
  eager: true,
  import: 'default',
  query: '?url',
})
const slides = ['01', '02', '03']
  .flatMap((index) =>
    ['cyberpunk', 'rdr2', 'eldenring', 'tlou2', 'ghostoftsushima', 'deathstranding', 'godofwar'].map(
      (name) => assets['../../../assets/guest_showcase/' + name + index + '.jpg'],
    ),
  )
  .filter((url): url is string => Boolean(url))

type Playing = Awaited<ReturnType<typeof playing>>
function Showcase({ library }: { library?: Playing }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [focused, setFocused] = useState(false)
  const count = library?.list.length || slides.length
  const position = index % count
  const game = library?.list[position]
  const image = game ? game.backdrop : slides[position]
  const url = game ? '/inicio/' + game.id : '/inicio'
  useEffect(() => {
    if (paused || focused || count < 2) return
    const timer = setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % count)
    }, 7000)
    return () => clearInterval(timer)
  }, [paused, focused, count])
  function move(delta: number) {
    setIndex((position + delta + count) % count)
  }

  return (
    <section className={s.hero} aria-label="Destacados">
      {image && (
        <img
          className={s.scene}
          src={image}
          alt=""
          fetchPriority="high"
          onError={(e) => {
            e.currentTarget.hidden = true
          }}
          key={image}
        />
      )}
      <div
        className={s.inner}
        onFocus={(event) => setFocused(!event.target.closest('button'))}
        onBlur={() => setFocused(false)}
      >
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
              <h2>
                Comienza a registrar
                <br /> tus juegos <em>ahora</em>.
              </h2>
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
              src={game.cover}
              alt=""
              onError={(e) => {
                e.currentTarget.hidden = true
              }}
            />
          </Link>
        )}
        {count > 1 && (
          <div className={s.controls}>
            <button type="button" onClick={() => move(-1)} aria-label="Imagen anterior">
              <IconChevronLeft size={18} aria-hidden />
            </button>
            <span aria-hidden>
              {String(position + 1).padStart(2, '0')} <span>/ {String(count).padStart(2, '0')}</span>
            </span>
            <button type="button" onClick={() => move(1)} aria-label="Imagen siguiente">
              <IconChevronRight size={18} aria-hidden />
            </button>
            <button type="button" onClick={() => setPaused((v) => !v)} aria-label={paused ? 'Reanudar' : 'Pausar'}>
              {paused ? (
                <IconPlayerPlayFilled size={15} aria-hidden />
              ) : (
                <IconPlayerPauseFilled size={15} aria-hidden />
              )}
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

export function Hero({ owner }: { owner?: string }) {
  const query = useRead('playing', [owner], (signal) => playing(owner!, signal), Boolean(owner))
  if (!owner) return <Showcase />
  return <Read query={query}>{(library) => <Showcase library={library} />}</Read>
}
