import { openDB, type DBSchema } from 'idb'
import type { Row } from '../features/catalog/model'

export type Snapshot = { owner: string; saved: number; rows: Row[] }
interface Offline extends DBSchema { library: { key: string; value: Snapshot } }
const ttl = 7 * 86400_000
let database: ReturnType<typeof openDB<Offline>> | undefined
const db = () => database ??= openDB<Offline>('corpus-library-v1:' + import.meta.env.VITE_SUPABASE_URL, 1, {
  upgrade(store) { store.createObjectStore('library') },
}).catch(error => { database = undefined; throw error })

// Solo una cuenta por dispositivo y proyecto. Las transacciones serializan las
// escrituras con el borrado de sesión, incluso si hay dos pestañas abiertas.
let active: string | null = null
export function currentSnapshot(value: Snapshot | undefined, owner: string | null, now: number) {
  return value && owner && value.owner === owner && now >= value.saved && now - value.saved < ttl
    ? value : undefined
}

export async function activateLibrary(owner: string | null) {
  active = owner
  const store = await db()
  if (owner !== active) return
  const tx = store.transaction('library', 'readwrite')
  const existing = await tx.store.get('current')
  if (existing && !currentSnapshot(existing, owner, Date.now())) await tx.store.delete('current')
  await tx.done
}

export async function readSnapshot(owner: string) {
  const snapshot = await (await db()).get('library', 'current')
  return owner === active ? currentSnapshot(snapshot, owner, Date.now()) : undefined
}

export async function saveSnapshot(owner: string, rows: Row[], saved: number) {
  const store = await db()
  if (active !== owner) return
  const tx = store.transaction('library', 'readwrite')
  const prior = await tx.store.get('current')
  if (active === owner && (!prior || prior.owner !== owner || prior.saved < saved)) {
    const summary = rows.map(({ game_id, games, status, completion_type, rating, platform }) => {
      const title = games && typeof games === 'object' && 'title' in games ? games.title : ''
      return { game_id, title, status, completion_type, rating, platform }
    })
    await tx.store.put({ owner, saved, rows: summary }, 'current')
  }
  await tx.done
}
