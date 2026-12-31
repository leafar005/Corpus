import { describe, expect, it } from 'vitest'
import {
  reviewPayload,
  reviewChanges,
  discardsReviewData,
  statuses,
  statusOf,
  reviewStatus,
  journalDate,
  latestByGame,
  referenceGames,
  matchesStatus,
  displayStatus,
} from '../../src/features/library/reviewModel'
import {
  levelProgress,
  genreStats,
  histogram,
  finishedGames,
  milestone,
} from '../../src/features/library/profileModel'
import { rankedDescription } from '../../src/features/library/collections'
import { ownedPath } from '../../src/features/library/media'
import { encoding, moveCrop, sourceRect } from '../../src/features/library/imageEncoding'
import { matchesSaga, sagaGame } from '../../src/features/library/sagas'
import { caseSize, platforms } from '../../src/features/library/platforms'
import { parseGame } from '../../src/features/catalog/model'
const input = {
  status: 'playing',
  rating: 2,
  rating_gameplay: 7,
  rating_narrative: 10,
  comment: 'Texto',
  play_time_hours: 23.5,
  image_urls: ['foto'],
  platform: 'PC',
  partner_ids: ['Luis', 'Luis'],
  is_replay: true,
  replay_number: 2,
  progress_percent: 80,
}
const now = new Date('2025-03-08T12:00:00Z')
describe('Partidas y biblioteca', () => {
  it('solo modifica la fecha visible sin normalizar datos ocultos heredados', () => {
    for (const status of ['wishlist', 'to_play'] as const) {
      const previous = { ...input, status, comment: '  Texto  ', completion_type: 'story' }
      const draft = { ...previous, review_date: '2021-08-07', platform: 'Otro' }
      const payload = reviewPayload('ana', 41, draft, previous, now)
      expect(reviewChanges(previous, payload, new Set())).toEqual({ created_at: payload.created_at })
      expect(reviewChanges(previous, payload, new Set(['platform']))).toEqual({
        created_at: payload.created_at,
      })
      expect(discardsReviewData(previous, status)).toBe(false)
      expect(discardsReviewData(input, status)).toBe(true)
    }
    expect(discardsReviewData({ status: 'playing', comment: 'Texto' }, 'to_play')).toBe(true)
    expect(discardsReviewData({ status: 'playing', play_time_hours: 5 }, 'to_play')).toBe(true)
    expect(discardsReviewData({ status: 'playing', image_urls: ['url'] }, 'wishlist')).toBe(true)
    expect(discardsReviewData({ status: 'beaten', comment: 'Reseña' }, 'playing')).toBe(true)
    expect(discardsReviewData({ status: 'beaten', play_time_hours: 12 }, 'playing')).toBe(false)
  })
  it('solo muestra un subestado si corresponde al estado de la partida', () => {
    expect(reviewStatus({ status: 'playing', completion_type: 'on_hold' })).toBe('En pausa')
    expect(reviewStatus({ status: 'beaten', completion_type: '100_percent' })).toBe('Platino')
    expect(reviewStatus({ status: 'playing', completion_type: '100_percent' })).toBe('Jugando')
    expect(reviewStatus({ status: 'wishlist', completion_type: 'on_hold' })).toBe('Wishlist')
  })
  it('normaliza los estados de Flutter y respeta sus campos', () => {
    expect(
      ['quiero', 'backlog', 'in progress', 'finished', 'platino', 'dropped', 'paused'].map(statusOf),
    ).toEqual(statuses)
    for (const status of statuses)
      expect(reviewPayload('ana', 41, { ...input, status }).status).toBe(
        status === 'completed' ? 'beaten' : status === 'on_hold' ? 'playing' : status,
      )
    expect(reviewPayload('ana', 41, { status: 'completed' })).toMatchObject({
      status: 'beaten',
      completion_type: '100_percent',
    })
    expect(reviewPayload('ana', 41, { status: 'on_hold' })).toMatchObject({
      status: 'playing',
      completion_type: 'on_hold',
    })
    for (const status of ['playing', 'beaten', 'abandoned'])
      expect(reviewPayload('ana', 41, { status }).completion_type).toBe('none')
    expect(reviewPayload('ana', 41, { status: 'beaten', rating_gameplay: 9 }).rating).toBeNull()
    expect(reviewPayload('ana', 41, { ...input, status: 'beaten' })).toMatchObject({
      rating: 2,
      partner_ids: ['Luis'],
      is_replay: true,
      progress_percent: 80,
    })
    expect(reviewPayload('ana', 41, input)).toMatchObject({
      status: 'playing',
      rating: null,
      rating_gameplay: null,
      rating_narrative: null,
      comment: null,
      image_urls: [],
      partner_ids: ['Luis'],
      platform: 'PC',
      play_time_hours: 23.5,
      is_replay: true,
      progress_percent: 80,
    })
    expect(reviewPayload('ana', 41, { status: 'beaten', rating: 0, rating_gameplay: 0 })).toMatchObject({
      rating: null,
      rating_gameplay: null,
    })
    const clear = {
      rating: null,
      comment: null,
      image_urls: [],
      partner_ids: [],
      platform: null,
      play_time_hours: null,
      is_replay: false,
      progress_percent: null,
    }
    for (const status of ['wishlist', 'to_play']) {
      expect(reviewPayload('ana', 41, { ...input, status })).toMatchObject(clear)
      expect(reviewPayload('ana', 41, { ...input, status }, input)).toMatchObject(clear)
    }
    expect(reviewPayload('ana', 41, { ...input, status: 'abandoned', completion_type: 'story' }).completion_type).toBe('none')
  })
  it('conserva la fecha al editar y sella un cambio de estado', () => {
    expect(reviewPayload('ana', 41, input, { ...input, created_at: '2020-01-01' }, now)).not.toHaveProperty(
      'created_at',
    )
    expect(reviewPayload('ana', 41, { ...input, status: 'beaten' }, input, now).created_at).toBe(
      now.toISOString(),
    )
    expect(
      reviewPayload('ana', 41, { ...input, review_date: '2021-08-07' }, input, now).created_at?.slice(0, 10),
    ).toBe('2021-08-07')
    const previous = { ...input, created_at: new Date(2023, 1, 7, 0, 15).toISOString() }
    expect(journalDate(previous)).toBe('2023-02-07')
    expect(
      reviewPayload('ana', 41, { ...input, review_date: '2023-02-07' }, previous, now),
    ).not.toHaveProperty('created_at')
    expect(() => reviewPayload('ana', 41, { ...input, review_date: '2023-02-30' }, previous, now)).toThrow()
    expect(journalDate({ played_until: '2020', played_from: '2019', created_at: '2022' })).toBe('2020')
  })
  it('el diario prioriza la fecha efectiva y la biblioteca la creación, incluso si la partida es anterior', () => {
    const newer = {
      game_id: 1,
      created_at: '2025-01-03',
      played_until: '2024-12-01',
      completion_type: 'story',
    }
    const earlier = { game_id: 1, created_at: '2024-12-12', completion_type: '100_percent' }
    expect(journalDate({ ...newer, effective_date: '2024-12-08' })).toBe('2024-12-08')
    for (const entries of [[newer, earlier], [earlier, newer]]) {
      expect(latestByGame(entries).get(1)).toBe(newer)
    }
    const last = { ...newer, id: 'b', status: 'beaten', rating: null, completion_type: null }
    const prior = { ...newer, id: 'a', rating: 9, updated_at: '2026-03-31' }
    const micro = { ...prior, created_at: '2025-01-03T00:00:00.000123Z' }
    expect(latestByGame([micro, last]).get(1)).toBe(micro)
    expect(referenceGames([{ game_id: 1, rating: 9 }], [prior, last])[0]).toMatchObject({
      rating: undefined, completion_type: null, status: 'beaten', last_played_at: '2024-12-01',
    })
    expect(histogram([{ game_id: 1, rating: 9 }], [last, prior]).every(n => n === 0)).toBe(true)
  })
  it('incluye un platino moderno o antiguo en ambos filtros, sin convertir la historia en platino', () => {
    for (const code of [displayStatus('beaten', '100_percent'), displayStatus('completed', null)]) {
      expect(matchesStatus(code, 'completed')).toBe(true)
      expect(matchesStatus(code, 'beaten')).toBe(true)
    }
    expect(matchesStatus(displayStatus('beaten', 'story'), 'completed')).toBe(false)
  })
  it('valida notas, fechas, horas y límites', () => {
    for (const bad of [
      { rating_gameplay: 12 },
      { progress_percent: 101 },
      { progress_percent: 1.2 },
      { play_time_hours: -1 },
      { replay_number: 0 },
      { played_from: '2025-08-01', played_until: '2024-01-01' },
    ])
      expect(() => reviewPayload('ana', 41, { ...input, status: 'beaten', ...bad })).toThrow()
    expect(() => reviewPayload('ana', -1, input)).toThrow()
  })
  it('cuenta juegos únicos, géneros con horas, hitos y niveles', () => {
    const row = {
      game_id: 1,
      games: { igdb_id: 1, title: 'Final Fantasy VII', genres: ['RPG', 'Indie'] },
      status: 'finished',
      rating: 8.8,
      updated_at: '2024-12-01',
      play_time_hours: 35,
    }
    expect(finishedGames([row], [row, row])).toHaveLength(1)
    expect(matchesSaga('final_fantasy', sagaGame(parseGame(row.games)!))).toBe(true)
    expect(
      matchesSaga(
        'final_fantasy',
        sagaGame(
          parseGame({ ...row.games, title: 'Super Smash Bros. Ultimate', collection: 'Final Fantasy' })!,
        ),
      ),
    ).toBe(false)
    expect(histogram([row], [row, row])[8]).toBe(1)
    expect(histogram([row], [{ ...row, rating: 6 }, row])[5]).toBe(1)
    expect(genreStats([row, row], '2024').map(([g, v]) => [g, v.hours])).toEqual([['RPG', 35]])
    expect(genreStats([row], '2023')).toEqual([])
    expect([0, 99, 100, 299, 300].map((x) => levelProgress(x).level)).toEqual([1, 1, 2, 2, 3])
    expect(milestone({ id: 'dark_souls_all' })).toBe(3)
    expect(milestone({ id: 'serie_5', saga_target: 10 })).toBe(10)
  })
  it('al arrastrar respeta el encuadre visible, la ampliación y los límites del original', () => {
    const crop = { ratio: 3, x: .5, y: .5, zoom: 1 }
    expect(moveCrop(crop, 1, 300, 10, -50)).toMatchObject({ x: .5, y: .75 })
    expect(moveCrop({ ...crop, zoom: 2 }, 1, 300, -150, 1000)).toMatchObject({ x: 1, y: 0 })
    expect(moveCrop({ ...crop, ratio: 1 }, 2, 200, 50, 80)).toMatchObject({ x: .25, y: .5 })
  })
  it('reduce el avatar después de recortar sin ampliar fotos pequeñas ni cambiar el encuadre', () => {
    const crop = { ratio: 1, x: .5, y: .5, zoom: 1 }
    expect(sourceRect(1200, 900, crop, 512)).toEqual({ x: 150, y: 0, w: 900, h: 900, width: 512, height: 512 })
    expect(sourceRect(240, 240, crop, 512)).toMatchObject({ width: 240, height: 240 })
  })
  it('recorta con zoom y respeta el formato binario aunque el MIME sea incorrecto', async () => {
    expect(sourceRect(1200, 900, { x: 1, y: 0, ratio: 3, zoom: 2 })).toMatchObject({
      x: 600,
      y: 0,
      width: 600,
      height: 200,
    })
    expect(sourceRect(3200, 1600)).toMatchObject({ width: 1600, height: 800 })
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'incorrecto.jpg', {
      type: 'image/jpeg',
    })
    expect((await encoding(file)).type).toBe('image/png')
    const jpeg = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'foto', { type: 'application/octet-stream' })
    expect((await encoding(jpeg)).type).toBe('image/jpeg')
  })
  it('interpreta listas históricas y ediciones PAL', () => {
    for (const prefix of ['[#ranked#]', '\u200B[ranked]'])
      expect(rankedDescription(prefix + '\nTexto')).toEqual({ isRanked: true, description: 'Texto' })
    expect(rankedDescription('Texto')).toEqual({ isRanked: false, description: 'Texto' })
    expect(caseSize('Nintendo Switch')).toMatchObject({ width: 105, height: 170 })
    expect(caseSize('PS5')).toMatchObject({ width: 135, height: 175 })
    expect(caseSize('PS2')).toMatchObject({ width: 135, height: 190 })
    expect(platforms.find((p) => p.id === 'PS1')?.spine).toBe(24)
  })
  it('limita la limpieza al objeto público de su dueño y bucket', () => {
    const base = 'https://corpus.test',
      path = '/storage/v1/object/public/avatars/ana/foto.png'
    expect(ownedPath(base + path, base, 'avatars', 'ana')).toBe('ana/foto.png')
    for (const url of [
      'https://otro.test' + path,
      base + path.replace('ana/', 'luis/'),
      base + path.replace('avatars', 'banners'),
      base + path + '/otro',
    ])
      expect(ownedPath(url, base, 'avatars', 'ana')).toBeNull()
  })
})
