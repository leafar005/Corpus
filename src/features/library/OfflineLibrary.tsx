import { useState, useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { readSnapshot } from '../../data/offlineLibrary'
import { statusLabels, str } from '../catalog/model'
import { displayStatus } from './reviewModel'
import s from './library.module.css'

function observe(change: () => void) {
  window.addEventListener('offline', change)
  window.addEventListener('online', change)
  return () => {
    window.removeEventListener('offline', change)
    window.removeEventListener('online', change)
  }
}
export function useOffline() {
  return useSyncExternalStore(observe, () => !navigator.onLine)
}

export function OfflineLibrary({ owner, active }: { owner: string; active: boolean }) {
  const [filter, setFilter] = useState('')
  const snapshot = useQuery({
    queryKey: ['offline-library', owner],
    queryFn: async () => await readSnapshot(owner) ?? null,
    networkMode: 'always',
    staleTime: 0,
    gcTime: 0,
  })
  if (snapshot.isPending) return <p role="status">Abriendo la copia local…</p>
  if (!snapshot.data) return <p role="status">No hay una copia reciente. Abre tu biblioteca con conexión para guardarla.</p>
  const entries = snapshot.data.rows.filter(row => {
    const visible = !active || ['playing', 'to_play', 'wishlist', 'on_hold'].includes(str(row.status))
    return visible && str(row.title).toLowerCase().includes(filter.trim().toLowerCase())
  })
  return <>
    <p role="status">Solo lectura · Copia del {new Date(snapshot.data.saved).toLocaleString('es')}</p>
    <label className={s.find}>Buscar en la copia
      <input type="search" value={filter} onChange={event => setFilter(event.target.value)} />
    </label>
    {entries.length ? <ul className={s.offline}>
      {entries.map(row => <li key={String(row.game_id)}>
        <strong>{str(row.title)}</strong>
        <span>{[statusLabels[displayStatus(row.status, row.completion_type) ?? ''], str(row.platform),
          row.rating != null ? String(row.rating) + '/10' : ''].filter(Boolean).join(' · ')}</span>
      </li>)}
    </ul> : <p>No hay juegos con estos filtros.</p>}
  </>
}
