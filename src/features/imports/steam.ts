import { getBackend } from '../../data/backend'
import { games, number, object, rows, str, type Row } from '../catalog/model'
import { assertOwner } from '../library/data'
import { initialSelection, type Entry, type Progress } from './match'

export async function steamProfile(owner: string, signal: AbortSignal) {
  const { data } = await getBackend()
    .from('users')
    .select('steam_id,steam_name')
    .eq('id', owner)
    .abortSignal(signal)
    .maybeSingle()
    .throwOnError()
  return data
}
async function invoke(name: string, body: Row, signal: AbortSignal) {
  const { data, error, response } = await getBackend().functions.invoke<unknown>(name, {
    body,
    signal,
    timeout: 130000,
  })
  signal.throwIfAborted()
  const result = object(error && response ? await response.json().catch(() => null) : data)
  if (result.error === 'PRIVATE_PROFILE')
    throw new Error(
      'Biblioteca privada. En los ajustes de privacidad de Steam haz públicos el perfil y los detalles de juegos, incluidas las horas jugadas.',
    )
  if (result.error === 'UPDATE_REQUIRED')
    throw new Error('Actualiza Corpus antes de iniciar una importación de Steam.')
  if (error || result.error)
    throw new Error(
      name === 'resolve-steam-id'
        ? 'No se pudo vincular Steam. Comprueba la URL o el identificador.'
        : 'Steam no ha respondido. Puedes reintentar la descarga.',
    )
  return result
}
export async function link(owner: string, urlOrId: string | null, signal: AbortSignal) {
  await assertOwner(owner)
  signal.throwIfAborted()
  const action = urlOrId === null ? { unlink: true } : { urlOrId: urlOrId.trim() }
  const result = await invoke('resolve-steam-id', { owner, ...action }, signal)
  if (result.success !== true || (urlOrId !== null && !result.steamId))
    throw new Error('Comprueba tu enlace o identificador de Steam.')
}
function stamp(raw: unknown) {
  const time = Date.parse(str(raw))
  return Number.isFinite(time) ? new Date(time).toISOString() : null
}
export function steamEntries(response: Row, owner: string, entries: Map<number, Entry>, jobId?: string) {
  const catalog = new Map(games(response.catalogGames).map((g) => [g.id, g]))
  for (const row of rows(response.userGames)) {
    if (row.user_id != null && row.user_id !== owner) continue
    const id = number(row.game_id)
    if (!id) continue
    const game = catalog.get(id)
    if (!game?.steam || game.steam < 1 || (id < 0 && game.steam !== -id)) continue
    const minutes = Math.max(0, Math.trunc(number(row.steam_playtime_minutes) ?? 0))
    const last = stamp(row.steam_last_played_at)
    entries.set(id, {
      key: crypto.randomUUID(),
      id,
      game,
      title: game.title,
      choices: [],
      selected: false,
      review: {
        status: 'beaten',
        platform: 'Steam',
        play_time_hours: minutes > 0 ? Number((minutes / 60).toFixed(1)) : null,
      },
      steam: {
        jobId,
        appId: game.steam,
        minutes,
        last,
        imported: stamp(row.steam_imported_at) ?? new Date().toISOString(),
      },
    })
  }
}
export async function download(
  owner: string,
  minPlaytimeMinutes: number,
  entries: Map<number, Entry>,
  signal: AbortSignal,
  progress: Progress,
  jobId: string,
) {
  const db = getBackend()
  progress('Consultando Steam', entries.size)
  const channel = db
    .channel('steam-import-' + owner + '-' + crypto.randomUUID())
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'steam_import_jobs', filter: 'user_id=eq.' + owner },
      (event) => {
        const job = object(event.new)
        if (!signal.aborted && job.user_id === owner && job.id === jobId)
          progress('Consultando Steam', number(job.processed_games) ?? 0, number(job.total_games))
      },
    )
    .subscribe()
  try {
    // Replay the immutable snapshot from the start on retry, including a lost last response.
    let cursor = 0
    entries.clear()
    for (let i = 0; i < 1000; i++) {
      await assertOwner(owner)
      signal.throwIfAborted()
      const result = await invoke('steam-library-import', { minPlaytimeMinutes, jobId, cursor }, signal)
      if (
        typeof result.done !== 'boolean' ||
        !Array.isArray(result.catalogGames) ||
        !Array.isArray(result.userGames)
      )
        throw new Error('Steam devolvió un lote incompleto.')
      steamEntries(result, owner, entries, jobId)
      if (result.done) {
        if (!entries.size) throw new Error('No hay juegos de Steam para este filtro.')
        return initialSelection([...entries.values()])
      }
      const next = number(result.resumeAt)
      if (!next || next <= cursor) throw new Error('Steam no ha avanzado. Reintenta la descarga.')
      cursor = next
      progress('Consultando Steam', cursor)
    }
    throw new Error('Steam no terminó la importación. Puedes reanudarla.')
  } finally {
    void db.removeChannel(channel)
  }
}
