import { expect, it } from 'vitest'
import { allPages } from '../../src/data/pages'
import { validUsername } from '../../src/features/account/username'
import { latestByGame, reviewPayload } from '../../src/features/library/reviewModel'

it.each([0, 201, 500, 501, 1000, 1001])('recupera las %i filas sin solapar páginas', async size => {
  const source = Array.from({ length: size }, (_, id) => ({ id }))
  const pages: number[] = []
  const result = await allPages(async (start, end) => {
    pages.push(start)
    return { data: source.slice(start, end + 1), error: null }
  })
  expect(result).toEqual(source)
  expect(pages).toEqual(Array.from({ length: Math.floor(size / 500) + 1 }, (_, i) => i * 500))
})

it('una página interrumpida no se interpreta como una lista completa', async () => {
  const first = Array.from({ length: 500 }, (_, id) => ({ id }))
  await expect(allPages(async start => start
    ? { data: null, error: new Error('red') }
    : { data: first, error: null })).rejects.toThrow('red')
})

it('registro y edición aceptan los mismos nombres tras quitar espacios', () => {
  for (const name of ['  abc  ', 'Ana.B_1-', 'a'.repeat(30)]) expect(validUsername(name)).toBe(true)
  for (const name of ['x', ' xy ', 'a b', 'a'.repeat(31)]) expect(validUsername(name)).toBe(false)
})

it('la fecha nula queda detrás de las partidas fechadas y desempata por identidad', () => {
  const a = { game_id: 1, id: 'a', created_at: null }
  const b = { ...a, id: 'b' }
  const dated = { ...a, id: '0', created_at: '2021-01-01' }
  expect(latestByGame([a, b]).get(1)).toBe(b)
  expect(latestByGame([b, a]).get(1)).toBe(b)
  expect(latestByGame([a, dated, b]).get(1)).toBe(dated)
})

it('solo edita un juego sin IGDB si coincide su identificador de Steam y deja la versión al servidor', () => {
  const draft = { status: 'beaten', review_date: '2024-01-02' }
  const now = new Date('2025-03-04')
  expect(() => reviewPayload('a', -42, draft, undefined, now, 41)).toThrow()
  const saved = reviewPayload('a', -42, draft, undefined, now, 42)
  expect(saved).toMatchObject({ game_id: -42, status: 'beaten' })
  expect(saved).not.toHaveProperty('updated_at')
})
