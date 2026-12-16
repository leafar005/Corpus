import { getBackend } from '../../data/backend'
import { CatalogResponse } from '../../platform/catalogResponse'
import { rows } from './model'
import type { Row } from './model'

export async function edge(name: string, body: Row, signal: AbortSignal) {
  const { data, error, response } = await getBackend().functions.invoke<unknown>(name, {
    body,
    signal,
    timeout: 15000,
  })
  signal.throwIfAborted()
  if (error) throw new CatalogError(response?.status ?? error.context?.status ?? 0)
  if (typeof data === 'string') return new CatalogResponse(new Response(data), signal).json()
  return data
}
export class CatalogError extends Error {
  constructor(readonly status: number) {
    super(
      status === 429 ? 'El catálogo está recibiendo demasiadas solicitudes.' : 'No se pudo cargar la información.',
    )
  }
}
export function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, ms)
    signal.addEventListener('abort', abort, { once: true })
  })
}
export async function igdb(query: string, signal: AbortSignal, endpoint = 'games'): Promise<Row[]> {
  for (let attempt = 0; ; attempt++) {
    try {
      const data = await edge('igdb-proxy', { endpoint, query }, signal)
      if (!Array.isArray(data)) throw new Error('El catálogo devolvió un formato inesperado.')
      return rows(data)
    } catch (error) {
      if (!(error instanceof CatalogError) || error.status !== 429 || attempt >= 2) throw error
      await wait(attempt === 0 ? 400 : 900, signal)
    }
  }
}
export const catalogColumns =
  'igdb_id,title,cover_url,release_date,genres,steam_app_id,summary,platforms,developer,publisher,publisher_id,category,game_type,parent_game,version_parent,themes,game_modes,player_perspectives,collection,franchises,game_engines,metacritic_score,metacritic_url,metacritic_user_score,metacritic_slug,metacritic_updated_at,duracionde_time'
export async function catalogRow(id: number, signal: AbortSignal) {
  const read = (columns: string) =>
    getBackend().from('games').select(columns).eq('igdb_id', id).abortSignal(signal).maybeSingle()
  const result = await read(catalogColumns + ',metacritic_critic_count,metacritic_user_rating_count')
  if (result.error?.code === '42703') return (await read(catalogColumns).throwOnError()).data as Row | null
  if (result.error) throw result.error
  return result.data as Row | null
}
export const catalogKey = (name: string, ...args: unknown[]) => ['catalog', name, ...args]
