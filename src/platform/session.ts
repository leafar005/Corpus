import { Capacitor, registerPlugin } from '@capacitor/core'
import type { CachedSettings } from '../data/preferenceCache'
import { defaults, readChanges } from '../data/settingsModel'

export const android = Capacitor.getPlatform() === 'android'
const session = registerPlugin<{
  storage(request: {
    op: 'get' | 'set' | 'remove' | 'legacy' | 'pendingPush' | 'finishPush'
    key: string
    value?: string
  }): Promise<{ value?: string; owner?: string; fields?: Record<string, unknown> }>
  setTheme(request: { theme: string }): Promise<void>
}>('CorpusSession')

export async function setNativeTheme(theme: string) {
  if (android) await session.setTheme({ theme })
}

export async function pendingPush(key: string) {
  return (await session.storage({ op: 'pendingPush', key })).owner
}
export async function finishPush(key: string) {
  await session.storage({ op: 'finishPush', key })
}
export const androidStorage = {
  async getItem(key: string) {
    try {
      return (await session.storage({ op: 'get', key })).value ?? null
    } catch {
      // Do not fall back to plaintext credentials if the OS invalidated the key.
      sessionStorage.setItem('corpus.reauthenticate', '1')
      return null
    }
  },
  async setItem(key: string, value: string) {
    await session.storage({ op: 'set', key, value })
    if (key.endsWith('-auth-token')) sessionStorage.removeItem('corpus.reauthenticate')
  },
  async removeItem(key: string) {
    await session.storage({ op: 'remove', key })
  },
}
export function legacySettings(fields: Record<string, unknown>, owned: boolean): CachedSettings {
  const prefix = 'VGhpcyBpcyB0aGUgcHJlZml4IGZvciBhIGxpc3Qu!'
  const input = { ...fields }
  for (const [key, value] of Object.entries(input)) {
    if (typeof value === 'string' && value.startsWith(prefix)) {
      try {
        input[key] = JSON.parse(value.slice(prefix.length))
      } catch {
        delete input[key]
      }
    }
  }
  const values = readChanges(input)
  if (!values.wishlist_countdown_style && values.anticipated_countdown_style)
    values.wishlist_countdown_style = values.anticipated_countdown_style
  let pending = {}
  if (owned && input.user_settings_dirty === true) {
    try {
      pending =
        typeof input.user_settings_pending_json === 'string'
          ? readChanges(JSON.parse(input.user_settings_pending_json))
          : values
    } catch {
      pending = values
    }
  }
  return { values: { ...defaults, ...values, ...pending }, pending }
}
export async function nativeSettings(project: string, owner: string, sessionKey: string) {
  const { Preferences } = await import('@capacitor/preferences')
  const key = 'corpus.preferences.' + project + '.' + owner
  const { value } = await Preferences.get({ key })
  if (value) {
    const stored = JSON.parse(value)
    return { values: { ...defaults, ...readChanges(stored.values) }, pending: readChanges(stored.pending) }
  }
  if (sessionKey) {
    const legacy = await session.storage({ op: 'legacy', key: sessionKey })
    if (owner === legacy.owner) return legacySettings(legacy.fields ?? {}, owner !== 'guest')
  }
  return { values: { ...defaults }, pending: {} }
}
export async function storeNativeSettings(project: string, owner: string, settings: CachedSettings) {
  const { Preferences } = await import('@capacitor/preferences')
  await Preferences.set({ key: 'corpus.preferences.' + project + '.' + owner, value: JSON.stringify(settings) })
}
