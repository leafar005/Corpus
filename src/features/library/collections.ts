import { moveItem } from './moveItem'
import { getBackend } from '../../data/backend'
import { number, str } from '../catalog/model'
import type { Row } from '../catalog/model'
import { allPages, assertOwner, card } from './data'
export const shelf = (owner: string, signal: AbortSignal) =>
  allPages((a, b) =>
    getBackend()
      .from('user_game_platforms')
      .select('game_id,platform_name,created_at,games(' + card + ')')
      .eq('user_id', owner)
      .order('created_at', { ascending: false })
      .order('game_id')
      .order('platform_name')
      .range(a, b)
      .abortSignal(signal),
  )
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
      cover: number(row.cover_game_id),
      order: number(row.sort_order) ?? 0,
      items: members.get(str(row.id)) ?? [],
    }
  })
}
export type Group = Awaited<ReturnType<typeof groups>>[number]
export async function storeGroup(
  owner: string,
  id: string,
  name: string,
  description: string,
  ranked: boolean,
  cover: number | null,
  order: number,
  editing: boolean,
) {
  if (!name.trim() || name.trim().length > 100)
    throw new Error('La colección necesita un nombre de hasta 100 caracteres.')
  const base = {
    name: name.trim(),
    description: rankedDescription(description).description || null,
    cover_game_id: cover,
  }
  const write = async (fields: typeof base & { is_ranked?: boolean }) => {
    const table = getBackend().from('game_groups')
    const result = editing
      ? table.update(fields).eq('id', id).eq('user_id', owner)
      : table.insert({ ...fields, id, user_id: owner, sort_order: order })
    await result.select('id').single().throwOnError()
  }
  try {
    await write({ ...base, is_ranked: ranked })
  } catch (error) {
    if (!missingRank(error)) throw error
    await write({
      ...base,
      description: ranked ? [rankedMarker, base.description].filter(Boolean).join('\n') : base.description,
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
export async function updateGroupItemNote(owner: string, group: string, itemId: string, note: string) {
  await changeGroupItem(owner, group, async () => {
    await getBackend()
      .from('game_group_items')
      .update({ note: note.trim() || null })
      .eq('id', itemId)
      .eq('group_id', group)
      .select('id').single().throwOnError()
  })
}
