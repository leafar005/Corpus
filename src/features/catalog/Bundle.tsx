import { IconClockHour4, IconExternalLink, IconTicket } from '@tabler/icons-react'
import { PageBar } from '../../ui/BackButton'
import { CoverMarks } from './CoverMarks'
import { useCoverMarks } from './useCoverMarks'
import { Skeleton } from '../../ui/Skeleton'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { CoverLink } from '../../ui/CoverLink'
import { Art, printedDate, Read, remaining, storeLogo, useCatalogTab, useClock, useRead } from './CatalogUI'
import { loadBundle } from './homeRepository'
import { igdb } from './api'
import { catalogFilters, listQuery } from './queries'
import { bundleGame, games, httpUrl, str } from './model'
import type { Game } from './model'
import s from './catalog.module.css'

const entities: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }
export function decodeEntities(value: string) {
  return value.replace(/&(?:(amp|quot|apos|lt|gt)|#(\d+)|#x([0-9a-f]+));/gi, (full, named, dec, hex) => {
    if (named) return entities[named.toLowerCase()] ?? full
    const code = Number.parseInt(dec ?? hex, dec ? 10 : 16)
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full
  })
}

// Algunos paquetes antiguos solo guardaron el nombre y la imagen. Se resuelven al abrirlos.
function LegacyItem({ title, cover, store }: { title: string; cover: string; store: string }) {
  const tab = useCatalogTab()
  const clean = decodeEntities(title).trim()
  const filters = catalogFilters(new URLSearchParams({ q: clean }))
  const result = useRead(
    'bundle-title',
    [clean],
    async (signal) => {
      const query = listQuery(filters, 0)
      const match = (list: Game[]) =>
        list.find((game) => decodeEntities(game.title).trim().toLowerCase() === clean.toLowerCase())?.id
      const primary = match(games(await igdb(query, signal)))
      if (primary) return primary
      const fallback = match(games(await igdb(query.replace('cover != null & ', ''), signal)))
      return fallback ?? null
    },
    Boolean(clean),
  )
  if (result.data) return <Navigate replace to={tab + '/' + result.data} />
  return (
    <section className={s.section}>
      <PageBar to={{ search: "" }} label="Volver al bundle" />
      <h1>{clean || 'Juego sin título'}</h1>
      <Art className={s.legacyCover} src={cover} />
      {clean && result.isPending ? (
        <Skeleton label="Buscando la ficha…" />
      ) : (
        <>
          <p>La tienda no incluyó el identificador de este juego.</p>
          {clean && <Link to={'/buscar?q=' + encodeURIComponent(clean)}>Buscar en Explorar</Link>}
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
              <PageBar to="/buscar" label="Volver a Explorar" />
              <h1>Bundle no disponible</h1>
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
        const logo = storeLogo(bundle.store)
        return (
          <article className={s.stack}>
            <PageBar fallback={tab} />
            <div className={s.bundleHead}>
              {logo ? (
                <img className={s.bundleLogo} src={logo} alt={bundle.store} />
              ) : (
                bundle.store && (
                  <span className={s.bundleStoreTag}>
                    <IconTicket size={18} aria-hidden />
                    {bundle.store}
                  </span>
                )
              )}
              <h1>{bundle.title}</h1>
            </div>
            <div className={s.bundleMeta}>
              {bundle.end && (
                <span className={s.bundleTimer}>
                  <IconClockHour4 size={17} aria-hidden />
                  <span>Termina el {printedDate(bundle.end)}</span>
                  <time className={s.ends} dateTime={bundle.end}>
                    {remaining(bundle.end, true, now)}
                  </time>
                </span>
              )}
              {bundle.url && (
                <a className={s.storeButton} href={bundle.url} target="_blank" rel="noreferrer">
                  Abrir tienda
                  <IconExternalLink size={17} aria-hidden />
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
                        <CoverLink cover={cover} title={title} to={tab + '/' + game.id + source} key={i} className={s.game}>
                          {content}
                        </CoverLink>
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
