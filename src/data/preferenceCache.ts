import { android, nativeSettings, storeNativeSettings } from '../platform/session'
import { openDB } from 'idb'
import type { DBSchema } from 'idb'
import { defaults, readChanges, settingsKeys } from './settingsModel'
import type { Changes, Settings } from './settingsModel'

export interface CachedSettings { values: Settings; pending: Changes }
interface CacheSchema extends DBSchema {
  accounts: { key: string; value: CachedSettings }
  migration: { key: string; value: boolean }
}
let database: ReturnType<typeof openDB<CacheSchema>> | undefined
const project = import.meta.env.VITE_SUPABASE_URL || 'local'
function db() {
  return database ??= openDB<CacheSchema>('corpus-preferences-v1:' + project, 1, {
    upgrade(db) { db.createObjectStore('accounts'); db.createObjectStore('migration') },
  }).catch(error => { database = undefined; throw error })
}

function stored(storage: Storage, key: string): unknown {
  try {
    const raw = storage.getItem(key)
    return raw === null ? undefined : JSON.parse(raw)
  } catch { return undefined }
}
export function legacyOwner(storage: Storage, sessionKey: string): string | null {
  const marker = 'corpus.flutter-owner.' + sessionKey
  const previous = stored(storage, marker)
  if (typeof previous === 'string' || previous === null) return previous
  const session = stored(storage, sessionKey)
  const user = session && typeof session === 'object' ? Reflect.get(session, 'user') : undefined
  const owner: string | null = typeof user?.id === 'string' ? user.id : null
  try { storage.setItem(marker, JSON.stringify(owner)) } catch { /* Lectura en modo restringido. */ }
  return owner
}
export function flutterCache(storage: Storage, importPending: boolean): CachedSettings {
  const fields = Object.fromEntries(settingsKeys.map(key => [key, stored(storage, 'flutter.' + key)]))
  const changes = readChanges(fields)
  if (!changes.wishlist_countdown_style && changes.anticipated_countdown_style) changes.wishlist_countdown_style = changes.anticipated_countdown_style
  let pending: Changes = {}
  if (importPending && stored(storage, 'flutter.user_settings_dirty') === true) {
    const raw = stored(storage, 'flutter.user_settings_pending_json')
    try { pending = typeof raw === 'string' ? readChanges(JSON.parse(raw)) : changes } catch { pending = changes }
  }
  return { values: { ...defaults, ...changes, ...pending }, pending }
}

export async function initializeCache(owner: string, previous: string | null) {
  const source = android ? await nativeSettings(project,owner,project==='local'?'':'sb-'+new URL(project).hostname.split('.')[0]+'-auth-token') : undefined
  const tx = (await db()).transaction(['accounts', 'migration'], 'readwrite')
  const accounts = tx.objectStore('accounts')
  const marker = tx.objectStore('migration')
  const migrated = await marker.get('flutter')
  let record = await accounts.get(owner)
  if (!record) {
    record = source ?? { values: { ...defaults }, pending: {} }
    if (!android && project !== 'local' && !migrated && owner === (previous ?? 'guest')) {
      record = flutterCache(localStorage, previous !== null)
      await marker.put(true, 'flutter')
    }
    await accounts.put(record, owner)
  }
  await tx.done
  if (android) await storeNativeSettings(project,owner,record)
  return record
}

export async function editCache(owner: string, edit: (record: CachedSettings) => CachedSettings) {
  const tx = (await db()).transaction('accounts', 'readwrite')
  const before = await tx.store.get(owner)
  if (!before) throw new Error('Las preferencias siguen cargando.')
  const next = edit(before)
  await tx.store.put(next, owner)
  await tx.done
  if (android) await storeNativeSettings(project,owner,next)
  return next
}
export async function getCache(owner: string) { return (await db()).get('accounts', owner) }

export async function forgetPreferences(owner: string) {
  await (await db()).delete('accounts', owner)
}
