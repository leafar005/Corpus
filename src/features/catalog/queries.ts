import { filterOptions } from './filterOptions'
import type { FilterKey } from './filterOptions'
export const pageSize = 35
export const cardFields = 'name,cover.image_id,first_release_date,summary,game_type,category,parent_game,version_parent,genres.name,themes.name,game_modes.name,player_perspectives.name,platforms.name,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,collection.name,collections.name,franchise.name,franchises.name,game_engines.name'
export const detailFields = cardFields + ',screenshots.image_id,artworks.image_id,artworks.width,artworks.height,artworks.alpha_channel,artworks.artwork_type,artworks.artwork_type.id,artworks.artwork_type.name,videos.video_id,websites.url,websites.type,websites.category,url,remakes,remasters,aggregated_rating'
export const filterKeys = Object.keys(filterOptions) as FilterKey[]
export const sorts = { total_rating_count: 'Popularidad', first_release_date: 'Fecha de lanzamiento', name: 'Alfabético' }
export function catalogFilters(params: URLSearchParams, group?: Group) {
  const chronological = group?.kind === 'coleccion' || group?.kind === 'franquicia'
  const defaultSort = chronological ? 'first_release_date' : 'total_rating_count'
  const sort = params.get('orden') ?? defaultSort
  const filters = filterKeys.map(key => {
    const selected = new Set(params.getAll(key))
    const ids = selected.size ? filterOptions[key].flatMap(([id]) => selected.has(String(id)) ? [id as number] : []) : []
    return { key, ids }
  })
  return { text: (params.get('q') ?? '').trim().slice(0, 180), sort: Object.hasOwn(sorts, sort) ? sort as keyof typeof sorts : 'total_rating_count' as const,
    ascending: (params.get('dir') ?? (chronological ? 'asc' : 'desc')) === 'asc', filters }
}
export const bucketNow = () => Math.floor(Date.now() / 300000) * 300
const romans = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x']
function wordMatch(word: string) {
  const arabic = romans.indexOf(word) + 1
  const alternate = arabic ? String(arabic) : romans[Number(word) - 1]
  const words = alternate ? [word, alternate] : [word]
  return '(' + words.flatMap(token => ['name', 'alternative_names.name'].map(field => field + ' ~ *"' + token + '"*')).join(' | ') + ')'
}
export type GroupKind = 'coleccion' | 'franquicia' | 'estudio' | 'editor'
export type Group = { kind: GroupKind; id: number }
export function listQuery(filters: ReturnType<typeof catalogFilters>, offset: number, group?: Group, now = bucketNow()) {
  const conditions = ['cover != null']
  const words = filters.text.toLowerCase().split(/\s+/).map(word => word.replace(/[\\";\p{Cc}]/gu, '')).filter(Boolean)
  const selected = filters.filters.filter(f => f.ids.length)
  let order = filters.sort + (filters.ascending ? ' asc' : ' desc')
  if (group) {
    const id = group.id
    if (group.kind === 'coleccion') conditions.push('((collection = (' + id + ')) | (collections = (' + id + ')))')
    else if (group.kind === 'franquicia') conditions.push('(franchise = ' + id + ' | franchises = (' + id + '))')
    else {
      conditions.push('involved_companies.company = (' + id + ')')
      if (!selected.some(f => f.key === 'game_type')) conditions.push('game_type = (0,8,9,10,11)')
      conditions.push('first_release_date <= ' + now)
      if (group.kind === 'editor') conditions.push('involved_companies.publisher = true')
      else if ([37,129,1012,26,56,305,401,908,170,769].includes(id)) conditions.push('involved_companies.developer = true')
    }
  } else if (!filters.text && !selected.length && filters.sort === 'total_rating_count' && !filters.ascending) {
    conditions.push('total_rating_count > 10', 'first_release_date <= ' + now)
    order = 'first_release_date desc'
  }
  if (words.length && order === 'total_rating_count desc') conditions.push('(total_rating_count != null | total_rating_count = null)')
  conditions.push(...words.map(wordMatch), ...selected.map(f => f.key + ' = (' + f.ids.join(',') + ')'))
  return 'fields ' + cardFields + '; where ' + conditions.join(' & ') + '; sort ' + order + '; limit ' + pageSize + '; offset ' + offset + ';'
}
