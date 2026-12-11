import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database'
import { editCache, getCache } from './preferenceCache'
import { defaults, readChanges, settingsKeys } from './settingsModel'
import type { Changes } from './settingsModel'

export function acknowledge(pending: Changes, sent: Changes) {
  return Object.fromEntries(Object.entries(pending).filter(([key, value]) =>
    JSON.stringify(Reflect.get(sent, key)) !== JSON.stringify(value))) as Changes
}

export async function reconcileSettings(client: SupabaseClient<Database>, owner: string, signal: AbortSignal) {
  async function synchronize() {
    const query = () => client.from('user_settings').select(settingsKeys.join(','))
      .eq('user_id', owner).abortSignal(signal).maybeSingle().throwOnError()
    signal.throwIfAborted()
    let remote = (await query()).data
    const cache = await getCache(owner)
    if (!cache) throw new Error('No hay caché para esta cuenta.')
    if (!remote) {
      await client.from('user_settings').upsert({ user_id: owner, ...cache.values },
        { onConflict: 'user_id', ignoreDuplicates: true }).abortSignal(signal).throwOnError()
    }
    const sent = cache.pending
    if (Object.keys(sent).length) {
      await client.from('user_settings').upsert({ user_id: owner, ...sent }, { onConflict: 'user_id', defaultToNull: false })
        .abortSignal(signal).throwOnError()
    }
    if (!remote || Object.keys(sent).length) remote = (await query()).data
    signal.throwIfAborted()
    if (!remote) throw new Error('No se pudieron leer los ajustes guardados.')
    const values = { ...defaults, ...readChanges(remote) }
    return editCache(owner, current => {
      const pending = acknowledge(current.pending, sent)
      return { values: { ...values, ...pending }, pending }
    })
  }
  // Serializa la subida de la misma cuenta incluso con dos pestañas abiertas.
  return navigator.locks ? navigator.locks.request('corpus.settings.' + owner, { signal }, synchronize) : synchronize()
}
