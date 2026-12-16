import { CoverMarks } from './CoverMarks'
import { useCoverMarks } from './useCoverMarks'
import { Skeleton } from '../../ui/Skeleton'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { Art, printedDate, Read, remaining, useCatalogTab, useClock, useRead } from './CatalogUI'
import { loadBundle } from './homeRepository'
import { igdb } from './api'
import { catalogFilters, listQuery } from './queries'
import { bundleGame, games, httpUrl, str } from './model'
import s from './catalog.module.css'

// Algunos paquetes antiguos solo guardaron el nombre y la imagen. Se resuelven al abrirlos.
function LegacyItem({ title, cover, store }: { title: string; cover: string; store: string }) {
  const tab = useCatalogTab()
  const filters = catalogFilters(new URLSearchParams({ q: title }))
  const result = useRead(
    'bundle-title',
    [title],
    async (signal) => {
      const candidates = games(await igdb(listQuery(filters, 0), signal))
      const exact = candidates.filter((game) => game.title.toLowerCase() === title.toLowerCase())
      return exact.length === 1 ? exact[0]!.id : null
    },
    Boolean(title),
  )
  if (result.data) return <Navigate replace to={tab + '/' + result.data} />
  return (
    <section className={s.section}>
      <Link to={{ search: '' }}>Volver al bundle</Link>
      <h1>{title || 'Juego sin título'}</h1>
      <Art className={s.legacyCover} src={cover} />
      {title && result.isPending ? (
        <Skeleton label="Buscando la ficha…" />
      ) : (
        <>
          <p>La tienda no incluyó el identificador de este juego.</p>
          {title && <Link to={'/buscar?q=' + encodeURIComponent(title)}>Buscar en Explorar</Link>}
          {store && (
            <a href={store} target="_blank" rel="noreferrer">
              Abrir tienda
            </a>
          )}
        </>
      )}
    </section>
  )
}

export function Bundle() {
  const [params] = useSearchParams()
  const { bundleId = '' } = useParams()
  const tab = useCatalogTab()
  const query = useRead('bundle', [bundleId], (signal) => loadBundle(bundleId, signal))
  const now = useClock()
  const { badges, types } = useCoverMarks()
  return (
    <Read query={query} shape="grid">
      {(bundle) => {
        if (!bundle)
          return (
            <section className={s.section}>
              <h1>Bundle no disponible</h1>
              <Link to="/buscar">Volver a Explorar</Link>
            </section>
          )
        const flat = /fanatical/i.test(bundle.store) || /humble choice/i.test(bundle.title)
        const tiers = flat
          ? [{ name: 'Juegos incluidos', items: bundle.tiers.flatMap((t) => t.items) }]
          : bundle.tiers
        const item = params.get('juego')
        const selected = item && /^\d+$/.test(item) ? tiers.flatMap((t) => t.items)[Number(item)] : undefined
        if (selected && !bundleGame(selected))
          return (
            <LegacyItem
              title={str(selected.title) || str(selected.name)}
              cover={httpUrl(selected.cover_url)}
              store={bundle.url}
            />
          )
        return (
          <article className={s.stack}>
            <div>
              <p>{bundle.store}</p>
              <h1>{bundle.title}</h1>
            </div>
            <div className={s.row}>
              {bundle.end && (
                <span>
                  Termina el {printedDate(bundle.end)} ·{' '}
                  <time className={s.ends} dateTime={bundle.end}>
                    {remaining(bundle.end, true, now)}
                  </time>
                </span>
              )}
              {bundle.url && (
                <a href={bundle.url} target="_blank" rel="noreferrer">
                  Abrir tienda
                </a>
              )}
            </div>
            {tiers
              .filter((t) => t.items.length)
              .map((tier, index) => (
                <section key={index} className={s.section}>
                  <h2>{tier.name}</h2>
                  <div className={s.grid + ' ' + s.bundleGrid}>
                    {tier.items.map((row, i) => {
                      const game = bundleGame(row)
                      const title = game?.title || str(row.title) || str(row.name) || 'Juego sin título'
                      const cover = game?.cover || httpUrl(row.cover_url)
                      const content = (
                        <>
                          <span className={s.frame}>
                            <Art src={cover} className={s.cover} />
                            {game && (
                              <CoverMarks
                                category={game.category}
                                badge={badges?.get(game.id)}
                                type={types?.get(game.id)}
                              />
                            )}
                          </span>
                          <strong data-cover-title={cover ? '' : undefined}>{title}</strong>
                        </>
                      )
                      const source = game && game.id < 0 ? '?bundle=' + encodeURIComponent(bundle.id) : ''
                      return game ? (
                        <Link title={title} to={tab + '/' + game.id + source} key={i} className={s.game}>
                          {content}
                        </Link>
                      ) : cover ? (
                        <Link
                          key={i}
                          className={s.game}
                          to={'?juego=' + tiers.flatMap((t) => t.items).indexOf(row)}
                          title={title}
                        >
                          {content}
                        </Link>
                      ) : (
                        <div key={i} className={s.game}>
                          {content}
                        </div>
                      )
                    })}
                  </div>
                </section>
              ))}
            {!tiers.some((t) => t.items.length) && <p>La tienda aún no ha publicado los juegos incluidos.</p>}
          </article>
        )
      }}
    </Read>
  )
}
