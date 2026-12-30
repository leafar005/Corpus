import { describe, expect, it } from 'vitest'
import { currentSnapshot } from '../../src/data/offlineLibrary'
import { mediaObject } from '../../src/ui/MediaImage'

describe('Lectura local por cuenta', () => {
  const snapshot = { owner: 'primera', rows: [], saved: 1000 }
  it('solo acepta la última semana de la misma cuenta', () => {
    expect(currentSnapshot(snapshot, 'primera', 1001)).toBe(snapshot)
    for (const owner of ['segunda', null]) expect(currentSnapshot(snapshot, owner, 1001)).toBeUndefined()
    for (const now of [999, 1000 + 7 * 86400_000]) expect(currentSnapshot(snapshot, 'primera', now)).toBeUndefined()
  })
  it('solo descarga imágenes privadas del proyecto configurado', () => {
    const base = 'https://corpus.test'
    const path = '/storage/v1/object/public/avatars/persona/test.jpg?cache=123'
    expect(mediaObject(base + path, base)).toEqual({ bucket: 'avatars', path: 'persona/test.jpg' })
    expect(mediaObject('https://otro.test' + path, base)).toBeUndefined()
    expect(mediaObject(base + path.replace('avatars', 'otro'), base)).toBeUndefined()
  })
})
