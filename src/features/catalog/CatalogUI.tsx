import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { tabForPath } from '../../app/navigation'
import { defaults } from '../../data/settingsModel'
import { Button } from '../../ui/Primitives'
import { useAccount } from '../account/AccountLayout'
import { useQuery } from '@tanstack/react-query'
import { catalogKey } from './api'
import { activeBundles } from './homeRepository'
import s from './catalog.module.css'

export function useCatalogSettings() { return useAccount().preferences.record?.values ?? defaults }
export function useCatalogTab() { return tabForPath(useLocation().pathname) ?? '/buscar' }
export function useRead<T>(name: string, args: readonly unknown[], read: (signal: AbortSignal) => Promise<T>, enabled = true) {
  return useQuery({ queryKey: catalogKey(name, ...args), queryFn: ({ signal }) => read(signal), enabled })
}
type Result<T> = { data: T | undefined; isError: boolean; refetch: () => unknown }
export function Read<T>({ query, children }: { query: Result<T>; children: (value: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>
  if (query.isError) return <div className={s.feedback}><p role="alert">No se pudo cargar esta sección.</p><Button variant="outline" onClick={() => query.refetch()}>Reintentar</Button></div>
  return <p role="status" className={s.muted}>Cargando…</p>
}
export function Art({ src, alt = '', lazy = true, className }: { src: string; alt?: string; lazy?: boolean; className?: string }) {
  const [failed, setFailed] = useState('')
  return src && failed !== src ? <img src={src} alt={alt} loading={lazy ? 'lazy' : 'eager'} decoding="async" className={className} onError={() => setFailed(src)} />
    : <span className={s.noArt + ' ' + (className ?? '')}>Imagen no disponible</span>
}
const dateFormat = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'UTC' })
export function printedDate(value: string) { return Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : '' }
export function remaining(end: string, full: boolean, now: number) {
  const delta = Date.parse(end) - now
  if (!Number.isFinite(delta)) return ''
  if (delta <= 0) return 'Finalizado'
  if (!full) { const days = Math.floor(delta / 86400000); return days + (days === 1 ? ' día' : ' días') }
  const minutes = Math.floor(delta / 60000)
  return Math.floor(minutes / 1440) + ' d · ' + (Math.floor(minutes / 60) % 24) + ' h · ' + (minutes % 60) + ' min'
}
export function useClock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer) }, [])
  return now
}
export function Bundles({ days, offer }: { days?: number; offer?: string | null }) {
  const tab = useCatalogTab()
  const query = useRead('bundles', [days], signal => activeBundles(signal, days))
  const now = useClock()
  return <Read query={query}>{list => {
    const active = list.filter(b => !b.end || Date.parse(b.end) > now)
    const matches = offer ? active.filter(b => b.title.trim() === offer) : []
    if (matches.length === 1 && matches[0])
      return <Navigate replace to={tab + '/bundle/' + encodeURIComponent(matches[0].id)} />
    const current = matches.length ? matches : active
    return <>{offer && !matches.length && <p role="status">La oferta del aviso ya no está disponible.</p>}
    {current.length ? <ul className={s.bundles}>{current.map(b => <li key={b.id}><Link to={tab + '/bundle/' + encodeURIComponent(b.id)}>
      <small>{b.store}</small><strong>{b.title}</strong>{b.end && <span>Termina el {printedDate(b.end)}</span>}
    </Link></li>)}</ul> : <p>No hay ofertas activas en este periodo.</p>}</>
  }}</Read>
}
