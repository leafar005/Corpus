import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useAccount } from '../account/AccountLayout'
import { referenceGames } from './reviewModel'
import { refreshLibrary } from './cache'
import { getBackend } from '../../data/backend'
import { rows, str } from '../catalog/model'
import { friendIds } from '../catalog/detailRepository'
import type { Row } from '../catalog/model'

export const card =
  'igdb_id,title,cover_url,release_date,genres,platforms,themes,game_modes,player_perspectives,metacritic_score,developer,publisher,publisher_id,category,game_type,steam_app_id,collection,franchises'
export const reviewFields =
  'id,user_id,game_id,status,rating,rating_gameplay,rating_narrative,rating_soundtrack,rating_visuals,comment,platform,completion_type,play_time_hours,is_replay,replay_number,played_from,played_until,progress_percent,image_urls,partner_ids,created_at,updated_at'
export const publicProfile =
  'id,username,display_name,bio,avatar_url,banner_url,platforms,xp,currently_playing_appid,currently_playing_name'
export async function assertOwner(owner: string) {
  const { data, error } = await getBackend().auth.getSession()
  if (error || !owner || data.session?.user.id !== owner)
    throw new Error('La sesión ha cambiado. Abre tu cuenta de nuevo.')
  return data.session.user
}
export async function readProfile(owner: string, mine: boolean, signal: AbortSignal) {
  const db = getBackend()
  const read = () =>
    db.from('users').select(publicProfile).eq('id', owner).abortSignal(signal).maybeSingle().throwOnError()
  const { data } = await read()
  if (data || !mine) return data
  const account = await assertOwner(owner)
  const suffix = owner.slice(0, 4)
  const prefix = (account.email?.split('@')[0] ?? 'jugador')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
  const base = prefix.length < 3 ? (prefix || 'user') + '_' + suffix : prefix.slice(0, 24)
  for (const username of [base, base.slice(0, 19) + '_' + suffix]) {
    signal.throwIfAborted()
    await assertOwner(owner)
    const saved = await db
      .from('users')
      .insert({ id: owner, username })
      .select(publicProfile)
      .abortSignal(signal)
      .single()
    if (saved.data) return saved.data
    // Otro cliente puede haber creado el mismo perfil mientras elegíamos el nombre.
    const current = await read()
    if (current.data) return current.data
    if (saved.error?.code !== '23505') throw saved.error
  }
  throw new Error('No se pudo crear el perfil.')
}
export async function allPages(
  read: (start: number, end: number) => PromiseLike<{ data: unknown; error: unknown }>,
) {
  const items: Row[] = []
  for (let start = 0; ; start += 500) {
    const { data, error } = await read(start, start + 499)
    if (error) throw error
    const page = rows(data)
    items.push(...page)
    if (page.length < 500) return items
  }
}
export async function library(owner: string, signal: AbortSignal) {
  const [list, history] = await Promise.all([libraryRows(owner, signal), reviewReferences(owner, signal)])
  return referenceGames(list, history).sort((a, b) => str(b.updated_at).localeCompare(str(a.updated_at)))
}

const libraryRows = (owner: string, signal: AbortSignal) =>
  allPages((a, b) =>
    getBackend()
      .from('user_games')
      .select(
        'game_id,status,rating,play_time_hours,last_played_at,updated_at,steam_owned,steam_playtime_minutes,is_steam_only,games(' +
          card +
          ')',
      )
      .eq('user_id', owner)
      .order('updated_at', { ascending: false })
      .order('game_id')
      .range(a, b)
      .abortSignal(signal),
  )
export const reviewReferences = (owner: string, signal: AbortSignal) =>
  allPages((a, b) =>
    getBackend()
      .from('reviews')
      .select('id,game_id,status,rating,completion_type,platform,play_time_hours,played_until,created_at')
      .eq('user_id', owner)
      .order('created_at', { ascending: false, nullsFirst: false })
      .order('id', { ascending: false })
      .range(a, b)
      .abortSignal(signal),
  )
export function reviews(owner: string, signal: AbortSignal) {
  let fields = reviewFields + ',effective_date'
  return allPages(async (a, b) => {
    const read = (columns: string) =>
      getBackend()
        .from('reviews')
        .select(columns + ',games(' + card + ')')
        .eq('user_id', owner)
        .order('created_at', { ascending: false, nullsFirst: false })
        .order('id', { ascending: false })
        .range(a, b)
        .abortSignal(signal)
    const result = await read(fields)
    if (result.error?.code !== '42703' || fields === reviewFields) return result
    fields = reviewFields
    return read(fields)
  })
}
export async function friends(owner: string, signal: AbortSignal) {
  const db = getBackend()
  const ids = await friendIds(owner, signal)
  const profiles = []
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await db
      .from('users')
      .select('id,display_name,username,avatar_url,xp,currently_playing_name')
      .in('id', ids.slice(i, i + 100))
      .abortSignal(signal)
      .throwOnError()
    profiles.push(...data)
  }
  return profiles.sort((a, b) => str(a.username).localeCompare(str(b.username), 'es'))
}
export function useLibraryAction(owner: string) {
  const client = useQueryClient()
  const { notify } = useAccount()
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  async function run(action: () => Promise<unknown>, done?: () => void) {
    if (running.current) return
    running.current = true
    setBusy(true)
    setIssue('')
    try {
      await assertOwner(owner)
      const message = await action()
      await assertOwner(owner)
      await refreshLibrary(client)
      if (typeof message === 'string' && message) notify(message)
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('corpus.library')
        channel.postMessage({ changed: true })
        channel.close()
      }
      done?.()
    } catch (error) {
      void refreshLibrary(client)
      const code = str((error as Row)?.code)
      if (code === 'PGRST116')
        setIssue('El registro ha cambiado. Vuelve a abrirlo para ver la versión actual.')
      else if (code) setIssue('No se pudieron guardar los cambios. Revisa los datos y vuelve a intentarlo.')
      else
        setIssue(
          error instanceof Error
            ? error.message
            : str((error as Row)?.message) || 'No se pudo completar. Puedes reintentar.',
        )
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { run, busy, issue }
}
