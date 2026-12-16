import { useEffect, useId } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { IconBrandSteam } from '@tabler/icons-react'
import { Link } from 'react-router'
import { getBackend } from '../../data/backend'
import { catalogKey } from '../catalog/api'
import { useCatalogTab, useRead } from '../catalog/CatalogUI'
import { uuid } from './profileModel'
import p from './profile.module.css'

// Restrict each channel to the profiles currently on screen.
export function usePlayingSync(ids: string[], friendsOf?: string) {
  const client = useQueryClient()
  const key = useId()
  const watched = ids
    .filter((id) => uuid.test(id))
    .sort()
    .join(',')
  useEffect(() => {
    if (!watched) return
    const db = getBackend()
    const targets = watched.split(',')
    const queryKey = friendsOf ? catalogKey('friend-list', friendsOf) : catalogKey('profile', targets[0])
    const channel = db.channel('steam-' + key + '-' + crypto.randomUUID())
    let active = true
    let timer: number | undefined
    const refresh = () => {
      if (!active) return
      clearTimeout(timer)
      timer = window.setTimeout(() => void client.invalidateQueries({ queryKey }), 120)
    }
    for (let i = 0; i < targets.length; i += 75) {
      const group = targets.slice(i, i + 75)
      const filter = group.length === 1 ? 'id=eq.' + group[0] : 'id=in.(' + group.join(',') + ')'
      channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'users', filter }, refresh)
    }
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') refresh()
    })
    const resume = () => {
      if (!document.hidden) refresh()
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', refresh)
    return () => {
      active = false
      clearTimeout(timer)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', resume)
      void db.removeChannel(channel)
    }
  }, [client, key, watched, friendsOf])
}

export function Playing({ app, name }: { app: number; name: string | null }) {
  const tab = useCatalogTab()
  const lookup = useRead('steam-game', [app], async (signal) => {
    const { data } = await getBackend()
      .from('games')
      .select('igdb_id')
      .eq('steam_app_id', app)
      .order('igdb_id', { ascending: false })
      .limit(1)
      .abortSignal(signal)
      .maybeSingle()
      .throwOnError()
    return data?.igdb_id ?? null
  })
  const label = (
    <>
      <IconBrandSteam size={20} aria-hidden /> Jugando en Steam · {name || 'Juego de Steam'}
    </>
  )
  return lookup.data ? (
    <Link className={p.steam} to={tab + '/' + lookup.data}>
      {label}
    </Link>
  ) : (
    <div>
      <button
        type="button"
        className={p.steam}
        disabled={lookup.isFetching}
        onClick={() => void lookup.refetch()}
      >
        {label}
      </button>
      {lookup.isError && <p role="alert">No se pudo abrir la ficha del juego. Pulsa para reintentar.</p>}
      {lookup.data === null && <small role="status">No se encontró el juego en el catálogo.</small>}
    </div>
  )
}
