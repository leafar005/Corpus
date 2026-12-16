import { expect, it } from 'vitest'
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
  ] as const) {
    expect(platformId(name)).toBe(correct)
    expect(compatible([name], correct)).toBe(true)
    expect(compatible([name], other)).toBe(false)
  }
  expect(compatible(['Mac'], 'Steam')).toBe(true)
  expect(compatible([], 'Steam')).toBe(false)
})

it('solo sugiere ediciones nuevas de juegos terminados y usa la última plataforma conocida', () => {
  const games = ['playing', 'wishlist', 'beaten', 'completed'].map((status, i) => ({
    games: { igdb_id: i + 1, title: 'Juego ' + i },
    status,
    steam_owned: true,
  }))
  const options = shelfOptions(
    games,
    [{ game_id: 3, platform_name: 'PlayStation 4' }],
    [
      { game_id: 3, platform: 'PS4' },
      { game_id: 3, platform: 'PS5' },
      { game_id: 4, platform: null },
      { game_id: 4, platform: 'PlayStation 5' },
    ],
  )
  expect(options.map((o) => [o.game.id, ...o.suggested])).toEqual([
    [3, 'Steam'],
    [4, 'PS5', 'Steam'],
  ])
})

it('mueve un elemento sin intercambiar ni alterar el orden de los intermedios', () => {
  const list = ['a', 'b', 'c', 'd']
  expect(moveItem(list, 0, 3)).toEqual(['b', 'c', 'd', 'a'])
  expect(moveItem(list, 3, 0)).toEqual(['d', 'a', 'b', 'c'])
  expect(moveItem(list, 1, -1)).toEqual(list)
})
