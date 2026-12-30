import { moveItem } from './moveItem'
import { getBackend } from '../../data/backend'
import { number, str } from '../catalog/model'
import type { Row } from '../catalog/model'
import { allPages, assertOwner, card } from './data'
const shelfKey = (row: Row) => Number(row.game_id) + ':' + str(row.platform_name)
const shelfStorageKey = (owner: string) => 'corpus:shelf-order:' + owner
function readLocalShelfOrder(owner: string): string[] {
  try {
    const raw = localStorage.getItem(shelfStorageKey(owner))
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}
function writeLocalShelfOrder(owner: string, keys: string[]) {
  try {
    localStorage.setItem(shelfStorageKey(owner), JSON.stringify(keys))
  } catch {
    // Ignore storage quota/privacy mode failures.
  }
}
function applyLocalShelfOrder(owner: string, rows: Row[]) {
  if (!rows.length || rows.some((row) => row.sort_order != null)) return rows
  const local = readLocalShelfOrder(owner)
  if (!local.length) return rows
  const positions = new Map(local.map((key, index) => [key, index]))
  return [...rows].sort((a, b) => (positions.get(shelfKey(a)) ?? Infinity) - (positions.get(shelfKey(b)) ?? Infinity))
}
const missingShelfOrder = (error: unknown) =>
  Boolean(
    error &&
      (/42703|42883|PGRST202/.test(str((error as Row).code)) ||
        /\b(sort_order|reorder_shelf)\b/.test(str((error as Row).message))),
  )
export async function shelf(owner: string, signal: AbortSignal) {
  const load = (withOrder: boolean) =>
    allPages((a, b) => {
      const query = getBackend()
        .from('user_game_platforms')
        .select((withOrder ? 'game_id,platform_name,sort_order,created_at,games(' : 'game_id,platform_name,created_at,games(') + card + ')')
        .eq('user_id', owner)
      return (withOrder ? query.order('sort_order', { ascending: true, nullsFirst: false }) : query)
        .order('created_at', { ascending: false })
        .order('game_id')
        .order('platform_name')
        .range(a, b)
        .abortSignal(signal)
    })
  let list
  try {
    list = await load(true)
  } catch (error) {
    if (!missingShelfOrder(error)) throw error
    list = await load(false)
  }
  return applyLocalShelfOrder(owner, list)
}
export async function reorderShelf(owner: string, list: Row[], index: number, target: number) {
  if (!list[index] || !list[target] || index === target) return
  const ordered = moveItem(list, index, target)
  writeLocalShelfOrder(owner, ordered.map(shelfKey))
  try {
    await getBackend()
      .rpc('reorder_shelf', {
        p_owner: owner,
        p_order: ordered.map((row) => ({
          game_id: Number(row.game_id),
          platform_name: str(row.platform_name),
        })),
      })
      .throwOnError()
  } catch (error) {
    if (!missingShelfOrder(error)) throw error
  }
}
export async function putBoxes(owner: string, ids: number[], editions: string[]) {
  if (!editions.length || !ids.length) throw new Error('Selecciona un juego y una plataforma.')
  await getBackend()
    .from('user_game_platforms')
    .upsert(
      [...new Set(ids)].flatMap((id) =>
        editions.map((platform_name) => ({ user_id: owner, game_id: id, platform_name })),
      ),
      { onConflict: 'user_id,game_id,platform_name', ignoreDuplicates: true },
    )
    .throwOnError()
}
export async function changeBox(owner: string, game: number, old: string, next: string | null, list: Row[]) {
  const db = getBackend()
  if (next === old) return
  const duplicate = list.some((row) => row.game_id === game && row.platform_name === next)
  const table = db.from('user_game_platforms')
  const change = next && !duplicate ? table.update({ platform_name: next }) : table.delete()
  await change.eq('user_id', owner).eq('game_id', game).eq('platform_name', old).select('game_id').single().throwOnError()
}
const base = 'id,user_id,name,description,cover_game_id,sort_order,created_at'
const items = 'id,group_id,game_id,note,sort_order,games(' + card + ')'
const rankedMarker = '[#ranked#]'
export function rankedDescription(value: unknown) {
  const raw = str(value)
  const marker = [rankedMarker, '\u200B[ranked]'].find((m) => raw.startsWith(m))
  return { isRanked: Boolean(marker), description: marker ? raw.slice(marker.length).trim() : raw }
}
const missingRank = (error: unknown) => Boolean(error && /\bis_ranked\b/.test(str((error as Row).message)))
export async function hasGroups(owner: string, signal: AbortSignal) {
  const { data } = await getBackend()
    .from('game_groups')
    .select('id')
    .eq('user_id', owner)
    .limit(1)
    .abortSignal(signal)
    .throwOnError()
  return data.length > 0
}
export async function groups(owner: string, signal: AbortSignal) {
  const load = (columns: string) =>
    allPages((a, b) =>
      getBackend()
        .from('game_groups')
        .select(columns)
        .eq('user_id', owner)
        .order('sort_order')
        .order('id')
        .range(a, b)
        .abortSignal(signal),
    )
  let list
  try {
    list = await load(base + ',is_ranked')
  } catch (error) {
    if (!missingRank(error)) throw error
    list = await load(base)
  }
  const members = new Map<string, Row[]>()
  for (let i = 0; i < list.length; i += 50) {
    const ids = list.slice(i, i + 50).map(g => str(g.id))
    const page = await allPages((a,b) => getBackend().from('game_group_items')
      .select(items).in('group_id', ids).order('group_id').order('sort_order').order('id')
      .range(a,b).abortSignal(signal))
    for (const member of page) {
      const id = str(member.group_id)
      if (!members.has(id)) members.set(id, [])
      members.get(id)!.push(member)
    }
  }
  return list.map((row) => {
    const legacy = rankedDescription(row.description)
    return {
      id: str(row.id),
      name: str(row.name),
      description: legacy.description,
      ranked: row.is_ranked === true || legacy.isRanked,
      rawDescription: row.description ?? null,
      rawRanked: row.is_ranked,
      cover: number(row.cover_game_id),
      order: number(row.sort_order) ?? 0,
      items: members.get(str(row.id)) ?? [],
    }
  })
}
export type Group = Awaited<ReturnType<typeof groups>>[number]
async function saveGroupChanges(owner: string, group: string, item: string | null, before: Row, changes: Row) {
  if (!Object.keys(changes).length) return
  const { data } = await getBackend().rpc('edit_library_group', {
    p_owner: owner, p_group: group, p_item: item, p_before: before, p_changes: changes,
  }).throwOnError()
  if (!data) throw new Error(
    'Otra sesión ha cambiado este campo o ha eliminado el registro. Tu borrador sigue aquí. Copia los cambios y vuelve a abrir el editor para comparar las versiones.',
  )
}
export async function storeGroup(
  owner: string,
  id: string,
  name: string,
  description: string,
  ranked: boolean,
  cover: number | null,
  order: number,
  previous: Group | null,
) {
  if (!name.trim() || name.trim().length > 100)
    throw new Error('La colección necesita un nombre de hasta 100 caracteres.')
  const base = {
    name: name.trim(),
    description: rankedDescription(description).description || null,
    cover_game_id: cover,
  }
  const legacyDescription = ranked ? [rankedMarker, base.description].filter(Boolean).join('\n') : base.description
  if (previous) {
    const before: Row = {}
    const changes: Row = {}
    function change(key: string, initial: unknown, next: unknown) {
      if (initial === next) return
      before[key] = initial
      changes[key] = next
    }
    change('name', previous.name, base.name)
    change('cover_game_id', previous.cover ?? null, cover)
    if (previous.ranked !== ranked || previous.description !== (base.description ?? '')) {
      // Cuando el marcador histórico codifica el orden, la descripción y el
      // indicador deben migrarse en la misma escritura.
      if (previous.rawRanked == null) {
        change('description', previous.rawDescription, legacyDescription)
      } else {
        change('description', previous.rawDescription, base.description)
        change('is_ranked', previous.rawRanked, ranked)
      }
    }
    return saveGroupChanges(owner, id, null, before, changes)
  }
  const write = (fields: typeof base & { is_ranked?: boolean }) => getBackend().from('game_groups')
    .insert({ ...fields, id, user_id: owner, sort_order: order }).select('id').single().throwOnError()
  try {
    await write({ ...base, is_ranked: ranked })
  } catch (error) {
    if (!missingRank(error)) throw error
    await write({
      ...base,
      description: legacyDescription,
    })
  }
}
export async function changeGroupItem(owner: string, group: string, act: () => PromiseLike<unknown>) {
  await assertOwner(owner)
  await getBackend()
    .from('game_groups')
    .select('id')
    .eq('id', group)
    .eq('user_id', owner)
    .single()
    .throwOnError()
  await act()
}
// Una sola sentencia conserva el orden incluso si se interrumpe la conexión.
export async function reorderGroups(owner: string, list: Group[], index: number, direction: number) {
  const target = index + direction
  if (!list[index] || !list[target] || !direction) return
  const ordered = moveItem(list, index, target)
  await getBackend().rpc('reorder_library', {
    p_owner: owner, p_group: null, p_order: ordered.map(g => ({ id: g.id, prior: g.order })),
  }).throwOnError()
}
export async function reorderItems(owner: string, group: Group, index: number, direction: number) {
  const target = index + direction
  if (!group.items[index] || !group.items[target] || !direction) return
  const ordered = moveItem(group.items, index, target)
  await getBackend().rpc('reorder_library', {
    p_owner: owner, p_group: group.id,
    p_order: ordered.map(g => ({ id: str(g.id), prior: Number(g.sort_order) })),
  }).throwOnError()
}
export async function updateGroupItemNote(owner: string, group: string, itemId: string, prior: string | null, note: string) {
  return saveGroupChanges(owner, group, itemId, { note: prior }, { note: note.trim() || null })
}
