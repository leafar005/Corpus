import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, test } from 'vitest'
import { CoverMarks } from '../../src/features/catalog/CoverMarks'
import { translateGenre, translateMode, translatePerspective, translateTheme } from '../../src/features/catalog/filterOptions'
import { localizedUrl, parseGame } from '../../src/features/catalog/model'
import { maxReviewPhotos, referenceGames, reviewPayload } from '../../src/features/library/reviewModel'
import { destination } from '../../src/features/social/model'
import { compatible, platformId, shelfOptions } from '../../src/features/library/shelfModel'
import { moveItem } from '../../src/features/library/moveItem'

it('separa generaciones de consolas y reconoce alias de las ediciones', () => {
  for (const [name, correct, other] of [
    ['PlayStation 5', 'PS5', 'PS4'],
    ['Xbox Series X|S', 'Xbox Series', 'Xbox One'],
    ['Nintendo Switch 2', 'Nintendo Switch 2', 'Nintendo Switch'],
    ['Nintendo Wii U', 'Wii U', 'Wii'],
    ['Game Boy Advance', 'Game Boy Advance', 'Game Boy'],
    ['PC (Microsoft Windows)', 'PC', 'Xbox'],
    ['SteamVR', 'VR', 'Steam'],
    ['PlayStation VR2', 'VR', 'PS4'],
    ['Sony PlayStation 4', 'PS4', 'PS5'],
    ['Android TV', 'Android', 'iOS'],
    ['Apple iOS', 'iOS', 'Mac'],
    ['GNU/Linux', 'Linux', 'Mac'],
  ] as const) {
    expect(platformId(name)).toBe(correct)
    expect(compatible([name], correct)).toBe(true)
    expect(compatible([name], other)).toBe(false)
  }
  expect(compatible(['Mac'], 'Steam')).toBe(true)
  expect(compatible([], 'Steam')).toBe(false)
})

it('solo sugiere ediciones nuevas de juegos terminados y respeta una última reseña sin plataforma', () => {
  const games = ['playing', 'wishlist', 'beaten', 'completed'].map((status, i) => ({
    game_id: i + 1,
    games: { igdb_id: i + 1, title: 'Juego ' + i },
    status,
    steam_owned: true,
  }))
  const records = referenceGames(games, [
    { game_id: 3, platform: 'PS4', created_at: '2025-01-01' },
    { game_id: 3, platform: 'PS5', created_at: '2024-01-01' },
    { game_id: 4, platform: 'PlayStation 5', created_at: '2024-01-01' },
    { game_id: 4, platform: null, created_at: '2025-01-01' },
  ])
  const options = shelfOptions(records, [{ game_id: 3, platform_name: 'PlayStation 4' }])
  expect(options.map((o) => [o.game.id, ...o.suggested])).toEqual([
    [3, 'Steam'],
    [4, 'Steam'],
  ])
})

it('mueve un elemento sin intercambiar ni alterar el orden de los intermedios', () => {
  const list = ['a', 'b', 'c', 'd']
  expect(moveItem(list, 0, 3)).toEqual(['b', 'c', 'd', 'a'])
  expect(moveItem(list, 3, 0)).toEqual(['d', 'a', 'b', 'c'])
  expect(moveItem(list, 1, -1)).toEqual(list)
})

it('oculta las insignias de estado primario fuera de Explorar y conserva subestados y notas', () => {
  const render = (props: Parameters<typeof CoverMarks>[0]) =>
    renderToStaticMarkup(createElement(CoverMarks, props))

  for (const status of ['playing', 'to_play', 'wishlist', 'abandoned']) {
    const libraryHtml = render({ badge: { status } })
    expect(libraryHtml).toBe('')
    const searchHtml = render({ badge: { status }, showStatus: true })
    expect(searchHtml).toContain('title="')
  }

  expect(render({ badge: { status: 'beaten' } })).toBe('')
  expect(render({ badge: { status: 'beaten' }, showStatus: true })).toContain('title="Terminado"')

  const pausedLibrary = render({ badge: { status: 'playing', rating: 8 }, type: 'on_hold' })
  expect(pausedLibrary).toContain('>8<')
  expect(pausedLibrary).toContain('data-extra="on_hold"')
  expect(pausedLibrary).not.toContain('title="Jugando"')
})

test('traduce géneros y temáticas al español sin emojis y respeta el límite de 4 fotos', () => {
  expect(translateGenre('Role-playing (RPG)')).toBe('Rol (RPG)')
  expect(translateTheme('Science fiction')).toBe('Ciencia ficción')
  expect(translateMode('Co-operative')).toBe('Cooperativo')
  expect(translatePerspective('Bird view / Isometric')).toBe('Vista isométrica')
  expect(translateGenre('Adventure')).not.toMatch(/\p{Extended_Pictographic}/u)
  expect(translateTheme('Horror')).not.toMatch(/\p{Extended_Pictographic}/u)

  expect(maxReviewPhotos).toBe(4)
  expect(() =>
    reviewPayload('u1', 41, {
      status: 'beaten',
      image_urls: ['https://a/1.jpg', 'https://a/2.jpg', 'https://a/3.jpg', 'https://a/4.jpg', 'https://a/5.jpg'],
    }),
  ).toThrow(/4 fotos/)
})

test('normaliza URLs localizadas, fallback de estudio y destinos de avisos de sistema', () => {
  expect(localizedUrl('https://www.gog.com/en/game/test', true)).toBe('https://www.gog.com/es/game/test')
  expect(localizedUrl('https://www.gog.com/xy/game/test', true)).toBe('https://www.gog.com/xy/game/test')
  expect(localizedUrl('https://store.playstation.com/product/en-us/123', true)).toBe(
    'https://store.playstation.com/product/es-es/123',
  )

  const parsed = parseGame({
    id: 500,
    name: 'Test',
    developer: 'Desconocido',
    involved_companies: [{ company: { id: 9, name: 'Estudio Fallback' }, publisher: true }],
  })
  expect(parsed?.developer.name).toBe('Estudio Fallback')

  expect(
    destination({
      id: 'n1',
      recipient_id: 'u1',
      actor_id: null,
      type: 'new_bundle',
      post_id: null,
      review_id: null,
      comment_id: null,
      metadata: { bundle_id: 'pack_1' },
      created_at: '2026-01-01T00:00:00Z',
      read_at: null,
    }),
  ).toBe('/buscar/bundle/pack_1')
  expect(
    destination({
      id: 'n2',
      recipient_id: 'u1',
      actor_id: null,
      type: 'wishlist_release',
      post_id: null,
      review_id: null,
      comment_id: null,
      metadata: { game_id: 41 },
      created_at: '2026-01-01T00:00:00Z',
      read_at: null,
    }),
  ).toBe('/buscar/41')
})
