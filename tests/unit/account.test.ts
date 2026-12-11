import { describe, expect, it, vi } from 'vitest'
import { acknowledge } from '../../src/data/settingsRepository'
import { defaults, normalizedOrder, readChanges, settingsKeys } from '../../src/data/settingsModel'
import { flutterCache, legacyOwner } from '../../src/data/preferenceCache'
import { backendFetch } from '../../src/platform/transport'
import fixture from '../fixtures/config.json'

function storage(values: Record<string, unknown> = {}): Storage {
  const map = new Map(Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)]))
  return {
    get length() { return map.size }, getItem: key => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value) }, removeItem: key => { map.delete(key) },
    clear: () => map.clear(), key: i => [...map.keys()][i] ?? null,
  }
}
describe('contrato de preferencias Flutter', () => {
  it('reconoce las trece columnas y los valores válidos de la migración', () => {
    expect(settingsKeys).toHaveLength(13)
    expect(readChanges(defaults)).toEqual(defaults)
    expect(readChanges({ mobile_grid_columns: 7, time_source_pref: 'otro', theme_color: 0xffff5252, theme_mode: 'dark', extra: 1 }))
      .toEqual({ theme_color: 0xffff5252, theme_mode: 'dark' })
  })
  it('preserva null explícito, inserta nuevas secciones y descarta las retiradas', () => {
    expect(readChanges({ theme_color: null })).toEqual({ theme_color: null })
    expect(normalizedOrder(['c', 'old', 'a', 'a'], ['a', 'b', 'c'])).toEqual(['c', 'b', 'a'])
  })
  it('restaura los cambios pendientes de su propietario y los valores antiguos', () => {
    const data = storage({ 'sb-ejemplo-auth-token': { user: { id: 'primera' } }, 'flutter.anticipated_countdown_style': 'full',
      'flutter.user_settings_dirty': true, 'flutter.user_settings_pending_json': '{"theme_color":null,"mobile_grid_columns":2}' })
    expect(legacyOwner(data, 'sb-ejemplo-auth-token')).toBe('primera')
    expect(flutterCache(data, true)).toMatchObject({ values: { wishlist_countdown_style: 'full', mobile_grid_columns: 2 },
      pending: { theme_color: null, mobile_grid_columns: 2 } })
    expect(flutterCache(data, false).pending).toEqual({})
  })
  it('recupera un JSON pendiente corrupto con las preferencias válidas presentes', () => {
    const data = storage({ 'flutter.localize_links': false, 'flutter.user_settings_dirty': true, 'flutter.user_settings_pending_json': '{' })
    expect(flutterCache(data, true).pending).toEqual({ localize_links: false })
  })
  it('conserva una segunda edición que llega mientras se guarda la primera', () => {
    expect(acknowledge({ theme_mode: 'light', home_sections_hidden: ['hero'], time_source_pref: 'duracionde' },
      { theme_mode: 'dark', home_sections_hidden: ['hero'] })).toEqual({ theme_mode: 'light', time_source_pref: 'duracionde' })
  })
})

describe('transporte nativo acotado y transporte web', () => {
  const base = fixture.VITE_SUPABASE_URL
  const options = { method: 'POST', headers: { authorization: 'Bearer fixture', apikey: 'fixture', 'content-type': 'application/json' },
    body: JSON.stringify({ gameId: 7 }) }
  it('conserva el cuerpo y el estado de error de una función JSON propia', async () => {
    const url = base + '/functions/v1/igdb-proxy'
    const native = vi.fn(async () => ({ status: 429, headers: { 'Retry-After': '4' }, url, data: '{"error":"límite"}' }))
    const web = vi.fn()
    const response = await backendFetch(base, true, native, web)(url, options)
    expect(native).toHaveBeenCalledWith(expect.objectContaining({ url, data: { gameId: 7 }, headers: options.headers, disableRedirects: true }))
    expect(response.status).toBe(429)
    expect(response.headers.get('retry-after')).toBe('4')
    expect(await response.json()).toEqual({ error: 'límite' })
    expect(web).not.toHaveBeenCalled()
  })
  it.each(['/auth/v1/token', '/rest/v1/user_settings', '/storage/v1/object/avatars/me/test.png', 'https://otro.test/functions/v1/igdb-proxy'])(
    'mantiene el transporte estándar para %s', async path => {
      const native = vi.fn()
      const web = vi.fn(async () => new Response(null, { status: 204 }))
      const url = new URL(path, base).href
      const binary = path.startsWith('/storage/')
      await backendFetch(base, true, native, web)(url, binary ? { method: 'POST', body: new Uint8Array([0, 255]) } : options)
      const request = (web.mock.calls as unknown as [Request][])[0]![0]
      expect(request.url).toBe(url)
      if (binary) expect([...new Uint8Array(await request.arrayBuffer())]).toEqual([0, 255])
      expect(native).not.toHaveBeenCalled()
    })
  it('emplea fetch web original también para las funciones JSON', async () => {
    const native = vi.fn()
    const web = vi.fn(async () => new Response('ok'))
    const url = base + '/functions/v1/igdb-proxy'
    await backendFetch(base, false, native, web)(url, options)
    expect(web).toHaveBeenCalledWith(url, options)
    expect(native).not.toHaveBeenCalled()
  })
})
