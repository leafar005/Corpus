import { Carousel } from '../../ui/Carousel'
import { Bone, Skeleton, type Shape } from '../../ui/Skeleton'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { CoverLink } from '../../ui/CoverLink'
import { tabForPath } from '../../app/navigation'
import { defaults } from '../../data/settingsModel'
import { Button } from '../../ui/Primitives'
import { useAccount } from '../account/AccountLayout'
import { useQuery } from '@tanstack/react-query'
import { catalogKey } from './api'
import { IconClockHour4, IconDeviceGamepad2, IconExternalLink, IconTicket } from '@tabler/icons-react'
import humble from '../../../assets/images/humble_logo.png'
import fanatical from '../../../assets/images/fanatical_logo.png'
import { bundleGame } from './model'
import { activeBundles } from './homeRepository'
import s from './catalog.module.css'

export function useCatalogSettings() { return useAccount().preferences.record?.values ?? defaults }
export function useCatalogTab() { return tabForPath(useLocation().pathname) ?? '/buscar' }
export function useRead<T>(name: string, args: readonly unknown[], read: (signal: AbortSignal) => Promise<T>, enabled = true) {
  return useQuery({ queryKey: catalogKey(name, ...args), queryFn: ({ signal }) => read(signal), enabled })
}
type Result<T> = { data: T | undefined; isError: boolean; refetch: () => unknown }
export function Read<T>({ query, children, shape, pending }: { pending?: ReactNode; shape?: Shape; query: Result<T>; children: (value: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>
  if (query.isError) return <div className={s.feedback}><p role="alert">No se pudo cargar esta sección.</p><Button variant="outline" onClick={() => query.refetch()}>Reintentar</Button></div>
  return pending ?? <Skeleton shape={shape} />
}
type ArtProps = {
  src: string
  alt?: string
  lazy?: boolean
  className?: string
  placeholder?: typeof IconDeviceGamepad2
}
export function Art({ src, alt = '', lazy = true, className, placeholder: Placeholder = IconDeviceGamepad2 }: ArtProps) {
  const [failed, setFailed] = useState('')
  return src && failed !== src ? <img key={src} src={src} alt={alt} data-art onLoad={(event) => {event.currentTarget.dataset.ready = 'true'}} loading={lazy ? 'lazy' : 'eager'} decoding="async" className={className} onError={() => setFailed(src)} />
    : <span className={s.noArt + ' ' + (className ?? '')} aria-hidden={!alt}><Placeholder aria-hidden size={30} />{alt && <span>{alt}</span>}</span>
}
const dateFormat = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'UTC' })
export function printedDate(value: string) { return Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : '' }
export function storeLogo(store: string) {
  return /humble/i.test(store) ? humble : /fanatical/i.test(store) ? fanatical : ''
}
export function remaining(end: string, full: boolean, now: number) {
  const delta = Date.parse(end) - now
  if (!Number.isFinite(delta)) return ''
  if (delta <= 0) return 'Finalizado'
  const days = Math.floor(delta / 86400000)
  if (!full) return days === 0 ? 'Menos de 1 día' : days + (days === 1 ? ' día' : ' días')
  const minutes = Math.floor(delta / 60000)
  const hours = Math.floor(minutes / 60) % 24
  const mins = minutes % 60
  return (days > 0 ? days + ' d · ' : '') + hours + ' h · ' + mins + ' min'
}
export function useClock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer) }, [])
  return now
}
export function Bundles({
  days,
  offer,
  heading,
}: {
  days?: number
  offer?: string | null
  heading?: ReactNode
}) {
  const tab = useCatalogTab()
  const query = useRead('bundles', [days], signal => activeBundles(signal, days))
  const now = useClock()
  const activeCount = query.data?.filter(b => !b.end || Date.parse(b.end) > now).length ?? 0
  if (heading && !offer && query.data !== undefined && activeCount === 0) return null
  const pending = (
    <div role="status" aria-busy="true" aria-label="Cargando ofertas" data-skeleton="bundles">
      <ul className={s.bundles} aria-hidden>{[1,2].map(n=><li key={n}>
        <div className={s.offerInfo}><Bone width="45%" height=".9rem"/><Bone width="91%" height="1.25rem"/><Bone width="62%" height=".8rem"/></div>
        <div className={s.montage}><Bone /></div>
      </li>)}</ul>
    </div>
  )
  const content = (
    <Read query={query} pending={pending}>{list => {
      const active = list.filter(b => !b.end || Date.parse(b.end) > now)
      const matches = offer ? active.filter(b => b.title.trim() === offer) : []
      if (matches.length === 1 && matches[0])
        return <Navigate replace to={tab + '/bundle/' + encodeURIComponent(matches[0].id)} />
      const current = matches.length ? matches : active
      return <>{offer && !matches.length && <p role="status">La oferta del aviso ya no está disponible.</p>}
      {current.length ? <Carousel label="Ofertas" className={s.bundles}>{current.map(b => {
        const logo = /humble/i.test(b.store) ? humble : /fanatical/i.test(b.store) ? fanatical : ''
        const covers = b.tiers.flatMap(t=>t.items.map(bundleGame)).filter(g=>g!==null).filter(g=>g.cover)
        const unique = [...new Map(covers.map(g=>[g.id,g])).values()].slice(0,4)
        const store = <small>{logo ? <img src={logo} alt="" width="24" height="24" loading="lazy" /> : <IconTicket size={20} aria-hidden />}{b.store}</small>
        return <li key={b.id}>
          <div className={s.offerInfo}>
            {b.url ? <a className={s.store} href={b.url} target="_blank" rel="noreferrer" aria-label={'Abrir tienda · ' + b.store}>
              {store}<IconExternalLink size={15} aria-hidden />
            </a> : store}
            <Link className={s.offer} to={tab + '/bundle/' + encodeURIComponent(b.id)}>
            <strong>{b.title}</strong>
            {b.end && <time dateTime={b.end}><IconClockHour4 size={15} aria-hidden />Quedan {remaining(b.end,true,now)}</time>}
            </Link>
          </div>
        {unique.length>0 && <span className={s.montage}>
          {unique.map(g=><CoverLink cover={g.cover} aria-label={'Abrir ficha de '+g.title} key={g.id} to={tab+'/'+g.id+(g.id<0?'?bundle='+encodeURIComponent(b.id):'')}><Art src={g.cover}/></CoverLink>)}
        </span>}</li>
      })}</Carousel> : <p>No hay ofertas activas en este periodo.</p>}</>
    }}</Read>
  )
  return heading ? <section className={s.section}>{heading}{content}</section> : content
}
