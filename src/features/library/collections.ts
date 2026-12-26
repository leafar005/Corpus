import { moveItem } from './moveItem'
import { getBackend } from '../../data/backend'
import { number, rows, str } from '../catalog/model'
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
  await change.eq('user_id', owner).eq('game_id', game).eq('platform_name', old).throwOnError()
}
const base = 'id,user_id,name,description,cover_game_id,sort_order,created_at'
const items = 'game_group_items(id,group_id,game_id,note,sort_order,games(' + card + '))'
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
        .select(columns + ',' + items)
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
  return list.map((row) => {
    const legacy = rankedDescription(row.description)
    return {
      id: str(row.id),
      name: str(row.name),
      description: legacy.description,
      ranked: row.is_ranked === true || legacy.isRanked,
      cover: number(row.cover_game_id),
      order: number(row.sort_order) ?? 0,
      items: rows(row.game_group_items).sort(
        (a, b) => Number(a.sort_order) - Number(b.sort_order) || str(a.id).localeCompare(str(b.id)),
      ),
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
  const updates = ordered.flatMap((g, i) =>
    g.order === i ? [] : [{ id: g.id, user_id: owner, name: g.name, sort_order: i }],
  )
  const db = getBackend()
  const { data } = await db
    .from('game_groups')
    .select('id,name,sort_order')
    .eq('user_id', owner)
    .in(
      'id',
      updates.map((row) => row.id),
    )
    .throwOnError()
  const existing = new Map(data.map((row) => [row.id, row]))
  if (
    list.some(
      (g) =>
        existing.has(g.id) &&
        (existing.get(g.id)?.name !== g.name || existing.get(g.id)?.sort_order !== g.order),
    ) ||
    data.length !== updates.length
  ) {
    throw new Error('Las colecciones han cambiado en otra sesión. Revisa el orden actualizado.')
  }
  await db.from('game_groups').upsert(updates, { onConflict: 'id' }).throwOnError()
}
export async function reorderItems(owner: string, group: Group, index: number, direction: number) {
  const target = index + direction
  if (!group.items[index] || !group.items[target] || !direction) return
  const ordered = moveItem(group.items, index, target)
  await changeGroupItem(owner, group.id, async () => {
    const updates = ordered.flatMap((g, i) =>
      g.sort_order === i
        ? []
        : [{ id: str(g.id), group_id: group.id, game_id: Number(g.game_id), sort_order: i }],
    )
    const db = getBackend()
    const { data } = await db
      .from('game_group_items')
      .select('id,sort_order')
      .eq('group_id', group.id)
      .in(
        'id',
        updates.map((row) => row.id),
      )
      .throwOnError()
    const existing = new Map(data.map((row) => [row.id, row.sort_order]))
    if (
      group.items.some((g) => existing.has(str(g.id)) && existing.get(str(g.id)) !== g.sort_order) ||
      data.length !== updates.length
    ) {
      throw new Error('La lista ha cambiado en otra sesión. Revisa el orden actualizado.')
    }
    await db.from('game_group_items').upsert(updates, { onConflict: 'id' }).throwOnError()
  })
}
export async function updateGroupItemNote(owner: string, group: string, itemId: string, note: string) {
  await changeGroupItem(owner, group, async () => {
    await getBackend()
      .from('game_group_items')
      .update({ note: note.trim() || null })
      .eq('id', itemId)
      .eq('group_id', group)
      .throwOnError()
  })
}
