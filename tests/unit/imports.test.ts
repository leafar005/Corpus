import { describe, expect, it, vi } from 'vitest'
import { backendFetch } from '../../src/platform/transport'
import { read } from '../../src/features/imports/read'
import { maxBytes, parse } from '../../src/features/imports/parser'
import { importedReview, reviewPayload } from '../../src/features/library/reviewModel'
import { choose, initialSelection, match, type Entry } from '../../src/features/imports/match'
import { steamEntries } from '../../src/features/imports/steam'
import { parseGame } from '../../src/features/catalog/model'
import { igdb } from '../../src/features/catalog/api'
import { createPlan } from '../../src/features/imports/save'

vi.mock('../../src/features/catalog/api', async (original) => ({
  ...(await original<typeof import('../../src/features/catalog/api')>()),
  igdb: vi.fn(),
}))
const encode = (value: string) => new TextEncoder().encode(value)
const file = (value: string, name = 'a.csv') => [...parse(encode(value), name)]
describe('Archivos de importación', () => {
  it('lee BOM, comillas, saltos, alias, comas decimales y fechas con zona', () => {
    const data = file(
      '\ufeffTítulo,ID,year,estado,nota,reseña,plataforma,horas,completion,date\r\n"Azul, ""uno""",4.0,2020.0,ARCHIVED,85,"hola\r\nmundo",PC,"2,5",platino,2025-03-01T04:30:00+02:00\r\n ,1\r\nCielo,2,,xyz,101,nan,null,-4,otra,ayer',
    )
    expect(data).toEqual([
      {
        title: 'Azul, "uno"',
        id: 4,
        year: 2020,
        date: '2025-03-01T02:30:00.000Z',
        review: {
          status: 'abandoned',
          rating: 8.5,
          comment: 'hola\nmundo',
          platform: 'pc',
          play_time_hours: 2.5,
          completion_type: '100_percent',
        },
      },
      {
        title: 'Cielo',
        id: 2,
        review: {
          status: 'wishlist',
          rating: null,
          comment: null,
          platform: null,
          play_time_hours: null,
          completion_type: 'none',
        },
      },
    ])
  })
  it('repara texto roto sin perder emojis y lee bytes de Windows-1252', () => {
    expect(file('game;score\nPokÃ©mon 🎮;9,5')[0]).toMatchObject({ title: 'Pokémon 🎮', review: { rating: 9.5 } })
    const [game] = parse(new Uint8Array([...encode('name\n'), 0x93, 0xf1, 0x94, 0x80]), 'x.csv')
    expect(game?.title).toBe('“ñ”€')
    expect(file('Lista\nUno')[0]?.title).toBe('Uno')
  })
  it('rechaza archivos grandes antes de abrir un worker o leer datos', async () => {
    const file = { name: 'library.har', size: maxBytes + 1 } as File
    await expect(read(file, new AbortController().signal, vi.fn())).rejects.toThrow('25 MiB')
  })
  it('comprueba el límite y errores de formato antes de guardar', () => {
    expect(() => parse(new Uint8Array(maxBytes + 1), 'x.csv')).toThrow('25 MiB')
    expect(() => file('id,unknown\n1,x')).toThrow('título')
    expect(() => file('game\n"incompleto')).toThrow('comilla')
    expect(() => file('{', 'test.har')).toThrow('dañado')
  })
  it('omite cabeceras y respuestas ilegibles, conserva la revisión reciente en JSON y HAR base64', () => {
    const game = { id: 44, name: 'Viaje', firstReleaseDate: 1609459200000 }
    const newest = {
      game,
      review: {
        status: 'WANT',
        ratingFloat: 8.25,
        rating: 9,
        modificationDate: 1704153600,
        comment: 'Crítica',
        markers: ['beaten', 'completionists'],
        detailInfo: [{ type: 'playingTime', seconds: 5400 }],
        platform: { name: 'PC' },
      },
    }
    const older = {
      items: [
        { game, review: { status: 'PLAYING', modificationDate: 1609459200000 } },
        { game, review: null },
      ],
    }
    const entries = [
      { text: '<' },
      { text: JSON.stringify(older) },
      { encoding: 'base64', text: Buffer.from(JSON.stringify(newest)).toString('base64') },
    ].map((content) => ({ request: { headers: [{ name: 'Cookie', value: 'omit' }] }, response: { content } }))
    const json = file(JSON.stringify([newest, older]), 'stash.json')
    expect(file(JSON.stringify({ log: { entries } }), 'example.har')).toEqual(json)
    expect(json).toEqual([
      {
        title: 'Viaje',
        id: 44,
        year: 2021,
        date: new Date(2024, 0, 2).toISOString(),
        review: {
          status: 'wishlist',
          rating: 8.25,
          comment: 'Crítica',
          platform: 'pc',
          play_time_hours: 1.5,
          completion_type: '100_percent',
        },
      },
    ])
  })
})
describe('Coincidencias y preparación', () => {
  it('distingue un único título exacto, candidatos ambiguos y búsquedas vacías', () => {
    const a = parseGame({ id: 1, name: 'Uno' })!,
      b = parseGame({ id: 2, name: 'Uno II' })!
    expect(choose('UNO', [a, b])).toBe(a)
    expect(choose('UNO', [a, { ...a, id: 3 }])).toBeUndefined()
    expect(choose('Sin título', [])).toBeUndefined()
  })
  it('agrupa por ID y título, limita la concurrencia a cuatro y no duplica el guardado', async () => {
    let count = 0,
      max = 0
    const mock = vi.mocked(igdb).mockImplementation(async (query) => {
      max = Math.max(max, ++count)
      await new Promise((resolve) => setTimeout(resolve, 2))
      count--
      return query.includes('where id') ? [{ id: 7, name: 'Uno' }] : [{ id: 8, name: 'Dos' }]
    })
    const items = await match(
      file('name,id\nA,7\nB,7\nDos,\ndos,\nTres,\nCuatro,\nCinco,\nSeis,'),
      new AbortController().signal,
      vi.fn(),
    )
    expect(mock).toHaveBeenCalledTimes(6)
    expect(max).toBe(4)
    expect(createPlan('user', items).items.map((i) => i.game.id)).toEqual([7, 8])
  })
  it('solo admite negativos con su AppID y conserva el origen de la fecha y las horas', () => {
    const entries = new Map<number, Entry>()
    steamEntries(
      {
        catalogGames: [
          { igdb_id: -42, title: 'Portal', steam_app_id: 42 },
          { igdb_id: -43, title: 'Otro', steam_app_id: 43 },
        ],
        userGames: [
          { game_id: -42, steam_playtime_minutes: 151, steam_last_played_at: '2025-06-02T03:04:00Z' },
          { game_id: -43, user_id: 'otra' },
        ],
      },
      'user',
      entries,
    )
    const data = initialSelection([...entries.values()])
    expect(data).toHaveLength(1)
    expect(createPlan('user', data).items[0]?.review).toMatchObject({
      game_id: -42,
      play_time_hours: 2.5,
      created_at: '2025-06-02T03:04:00.000Z',
    })
    expect(() => importedReview('user', -42, { status: 'playing' }, 43)).toThrow()
    expect(() => reviewPayload('user', -42, { status: 'playing' })).toThrow()
    expect(importedReview('user', 42, { status: 'wishlist', comment: 'Mantener', rating: 0.5 })).toMatchObject({
      rating: null,
      comment: 'Mantener',
    })
  })
})

it('reserva el tiempo adicional de Capacitor para la descarga de Steam', async () => {
  const base = 'https://supabase.corpus.test'
  const native = vi.fn(async () => ({ status: 200, headers: {}, url: base, data: '{}' }))
  const fetcher = backendFetch(base, true, native, vi.fn())
  const options = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }
  await fetcher(base + '/functions/v1/steam-library-import', options)
  await fetcher(base + '/functions/v1/igdb-proxy', options)
  expect(native).toHaveBeenNthCalledWith(1, expect.objectContaining({ readTimeout: 130000 }))
  expect(native).toHaveBeenNthCalledWith(2, expect.objectContaining({ readTimeout: 30000 }))
})
