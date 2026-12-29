import { describe, expect, it } from 'vitest'
import { catalogFilters, filterKeys, listQuery } from '../../src/features/catalog/queries'
import { filterOptions } from '../../src/features/catalog/filterOptions'
import { category, gameId, games, httpUrl, igdbImageSize, localizedUrl, parseGame } from '../../src/features/catalog/model'
import { decodeEntities } from '../../src/features/catalog/Bundle'

describe('contratos del catálogo',()=>{
  it('conserva alias numéricos, versiones y filtros reconocidos en orden estable',()=>{
    const q = listQuery(catalogFilters(new URLSearchParams('q=Final+4&game_type=0&platforms=48&platforms=6&genres=999999')),35)
    expect(q).toContain('alternative_names.name ~ *"iv"*')
    expect(q).toContain('alternative_names.name ~ *"final"*')
    expect(q).toContain('platforms = (6,48)')
    expect(q).toContain('game_type = (0)')
    expect(q).not.toContain('parent_game = null')
    expect(q).not.toContain('genres =')
    expect(q).toContain('limit 35; offset 35;')
  })
  it('incluye las seis dimensiones y combina valores repetidos sin duplicar cláusulas',()=>{
    const p = new URLSearchParams()
    for (const key of filterKeys) p.append(key,String(filterOptions[key][0][0]))
    p.append('platforms','6')
    const q = listQuery(catalogFilters(p),0)
    for (const key of filterKeys) expect(q).toContain(key+' = (')
    expect(q).not.toContain('6,6')
  })
  it('acota los términos de usuario y valida orden y dirección',()=>{
    const q = listQuery(catalogFilters(new URLSearchParams({q:'  a";\\\n VI ',orden:'campo inventado'})),0)
    expect(q).toContain('name ~ *"a"*')
    expect(q).toContain('name ~ *"6"*')
    expect(q).toContain('sort total_rating_count desc')
    expect(q.split(';')).toHaveLength(6)
  })
  it('respeta las consultas populares, de distribuidora, de estudio y de saga',()=>{
    const filters = catalogFilters(new URLSearchParams())
    expect(listQuery(filters,0,undefined,300)).toContain('first_release_date <= 300; sort first_release_date desc')
    expect(listQuery(filters,0,{kind:'editor',id:37})).toContain('involved_companies.publisher = true')
    expect(listQuery(filters,0,{kind:'estudio',id:37})).toContain('involved_companies.developer = true')
    expect(listQuery(filters,0,{kind:'coleccion',id:4})).toContain('collections = (4)')
    expect(listQuery(filters,0,{kind:'franquicia',id:4})).toContain('franchises = (4)')
    const group = {kind:'coleccion' as const,id:8}
    expect(listQuery(catalogFilters(new URLSearchParams(),group),0,group)).toContain('sort first_release_date asc')
    expect(listQuery(catalogFilters(new URLSearchParams('orden=name&dir=desc'),group),0,group)).toContain('sort name desc')
  })
  it('recupera los formatos JSON guardados por el cliente anterior',()=>{
    const game = parseGame({ id:5, genres:'["Puzle"]', platforms:'PC', franchises:'[{"name":"Corpus","id":6}]',
      collection:'Serie', collection_id:3, screenshots:'["sc123"]', videos:['abcdefghijk'] })
    expect(game).toMatchObject({ genres:['Puzle'], platforms:['PC'], franchises:[{name:'Corpus',id:6}],
      collections:[{name:'Serie',id:3}], screens:['https://images.igdb.com/igdb/image/upload/t_screenshot_big/sc123.jpg'], videos:['abcdefghijk'] })
    expect(gameId(0)).toBeUndefined()
  })
  it('cambia el tamaño solo en las rutas de imágenes de IGDB',()=>{
    const root = 'https://images.igdb.com/igdb/image/upload/'
    const file = '/co123.webp?v=2'
    for (const size of ['thumb', 'cover_big', 'cover_big_2x', 'original']) {
      expect(igdbImageSize(root + 't_' + size + file, 'original')).toBe(root + 't_original' + file)
    }
    const external = 'https://example.com/igdb/image/upload/t_cover_big' + file
    expect(igdbImageSize(root + 't_cover_big' + file, 'cover_big_2x')).toBe(root + 't_cover_big_2x' + file)
    for (const url of [root + 't_original' + file, root + 't_1080p' + file, external]) {
      expect(igdbImageSize(url, 'cover_big_2x')).toBe(url)
    }
    expect(igdbImageSize(external, 'original')).toBe(external)
    expect(igdbImageSize('', 'original')).toBe('')
  })
  it('interpreta filas antiguas, campos parciales y enlaces de tienda',()=>{
    expect(gameId('5.5')).toBeUndefined()
    expect(games([null,{}, {igdb_id:-73,title:'Steam',genres:['Puzzle']}])[0]).toMatchObject({id:-73,genres:['Puzzle'],cover:''})
    expect(parseGame({id:9,collection:{id:3,name:'Serie'},first_release_date:1,cover:{image_id:'../x'}})).toMatchObject({release:'1970-01-01',collections:[{id:3,name:'Serie'}],cover:''})
    expect(category({version_parent:1},'Otro')).toBe(11)
    expect(category({game_type:8},'Otro')).toBe(8)
    expect(httpUrl('javascript:void(0)')).toBe('')
    expect(localizedUrl('https://store.steampowered.com/app/42/',true)).toContain('l=spanish')
    expect(localizedUrl('https://store.steampowered.com/app/42/',false)).toBe('https://store.steampowered.com/app/42/')
  })
  it('permite filtrar por game_type en estudio/editor, evita falsos Mod y decodifica entidades HTML', () => {
    const q = listQuery(catalogFilters(new URLSearchParams('game_type=1')), 0, { kind: 'estudio', id: 37 })
    expect(q).toContain('game_type = (1)')
    expect(q).not.toContain('game_type = (0,8,9,10,11)')
    expect(category({ game_type: 0, summary: 'Includes full PC mod support' }, 'Juego Principal')).toBe(0)
    expect(category({ game_type: 0, parent_game: 10, summary: 'Total conversion mod' }, 'Expansión')).toBe(5)
    expect(category({ game_type: 0 }, "Garry's Mod")).toBe(5)
    expect(decodeEntities('Tom &amp; Jerry&#039;s &quot;Quest&quot;')).toBe('Tom & Jerry\'s "Quest"')
  })
  it('prioriza key art panorámico de mayor resolución para el fondo y etiqueta cada tipo de artwork', () => {
    const dredge = parseGame({
      id: 164867,
      name: 'DREDGE',
      artworks: [
        { image_id: 'ar4dxp', width: 1000, height: 1000, alpha_channel: false, artwork_type: 1 },
        { image_id: 'ar4dxo', width: 1920, height: 620, alpha_channel: false, artwork_type: 2 },
        { image_id: 'ar4dxv', width: 1000, height: 1000, alpha_channel: false, artwork_type: 3 },
        { image_id: 'ar77ub', width: 3840, height: 1240, alpha_channel: false, artwork_type: 2 },
        { image_id: 'ar67f3', width: 640, height: 360, alpha_channel: true, artwork_type: 7 },
        { image_id: 'ar5hgw', width: 616, height: 353, alpha_channel: false, artwork_type: 3 },
      ],
    })
    expect(dredge?.backdrop).toBe('https://images.igdb.com/igdb/image/upload/t_1080p/ar77ub.jpg')
    expect(dredge?.artworks.map(item => item.type)).toEqual([
      'Artwork',
      'Key art sin logo',
      'Key art con logo',
      'Key art sin logo',
      'Logo (color)',
      'Key art con logo',
    ])
    const onlyUnsuitable = parseGame({
      id: 99,
      name: 'Sin fondo',
      artworks: [
        { image_id: 'logo1', width: 1000, height: 400, alpha_channel: true, artwork_type: 7 },
        { image_id: 'icon1', width: 512, height: 512, alpha_channel: false, artwork_type: 12 },
        { image_id: 'sq1', width: 1000, height: 1000, alpha_channel: false, artwork_type: 1 },
      ],
    })
    expect(onlyUnsuitable?.backdrop).toBe('')
  })
})
