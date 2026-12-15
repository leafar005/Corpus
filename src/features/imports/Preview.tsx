import { useEffect, useRef, useState } from 'react'
import { Dialog } from '../../ui/Dialog'
import { Button } from '../../ui/Primitives'
import { statusLabels, str, type Game } from '../catalog/model'
import { Form } from '../library/ReviewEditor'
import { effectiveRating, importedReview, statuses, statusOf } from '../library/reviewModel'
import { WindowList } from '../social/WindowList'
import { search, type Entry } from './match'
import { selected } from './save'
import s from './imports.module.css'

function Resolve({ entry, choose, close }: { entry: Entry; choose: (g: Game) => void; close: () => void }) {
  const [choices, setChoices] = useState(entry.choices)
  const [message, setMessage] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  async function find(name: string) {
    request.current?.abort()
    const controller = (request.current = new AbortController())
    setMessage('Buscando…')
    try {
      const games = await search(name, controller.signal)
      if (!controller.signal.aborted) {
        setChoices(games)
        setMessage(games.length ? '' : 'Sin resultados. Prueba otro título.')
      }
    } catch {
      if (!controller.signal.aborted) setMessage('No se pudo consultar IGDB. Vuelve a buscar.')
    }
  }
  return (
    <Dialog title="Elegir juego" onCancel={close}>
      <form
        className={s.tools}
        onSubmit={(e) => {
          e.preventDefault()
          void find(String(new FormData(e.currentTarget).get('name')))
        }}
      >
        <label>
          Título en IGDB
          <input name="name" defaultValue={entry.title} maxLength={180} required />
        </label>
        <Button type="submit">Buscar en IGDB</Button>
      </form>
      <p role="status">{message}</p>
      <div className={s.list}>
        {choices.map((game) => (
          <Button variant="outline" key={game.id} onClick={() => choose(game)}>
            {game.title} · {game.release.slice(0, 4) || 'Sin fecha'} · #{game.id}
          </Button>
        ))}
      </div>
      <Button variant="ghost" onClick={close}>
        Cancelar
      </Button>
    </Dialog>
  )
}
const filters = {
  all: 'Todos',
  matched: 'Identificados',
  ambiguous: 'Varias opciones',
  missing: 'Sin coincidencia',
}
const kind = (entry: Entry) => (entry.game ? 'matched' : entry.choices.length ? 'ambiguous' : 'missing')
function summary(entry: Entry) {
  const review = entry.review
  const score = effectiveRating(review)
  const date = str(review.review_date) || entry.steam?.last || entry.date
  return [
    statusLabels[review.status],
    score ? score.toLocaleString('es-ES') + '/10' : '',
    str(review.platform),
    entry.steam ? entry.steam.minutes + ' min' : review.play_time_hours ? review.play_time_hours + ' h' : '',
    date ? new Date(date).toLocaleDateString('es-ES') : '',
    entry.game && entry.game.id < 0 ? 'Solo en Steam' : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

type Props = { owner: string; initial: Entry[]; save: (items: Entry[]) => void; close: () => void }
export function Preview({ owner, initial, save, close }: Props) {
  const [entries, setEntries] = useState(initial)
  const [filter, setFilter] = useState('all')
  const [status, setStatus] = useState('')
  const [text, setText] = useState('')
  const [dialog, setDialog] = useState<{ entry: Entry; edit: boolean }>()
  const filtered = entries.filter(
    (item) =>
      (!status || item.review.status === status) &&
      (filter === 'all' || kind(item) === filter) &&
      (item.title + ' ' + (item.game?.title ?? '')).toLowerCase().includes(text.trim().toLowerCase()),
  )
  const chosen = selected(entries)
  const ids = new Set(chosen.map((e) => e.game.id))
  const selectable = filtered.filter((e) => e.game)
  function change(next: Entry) {
    setEntries(
      entries.map((e) =>
        e.key === next.key
          ? next
          : next.selected && e.selected && e.game?.id === next.game?.id
            ? { ...e, selected: false }
            : e,
      ),
    )
    setDialog(undefined)
  }
  function toggleAll(select: boolean) {
    const visible = new Set(selectable.map((e) => e.key))
    const taken = new Set(chosen.map((e) => e.game.id))
    setEntries(
      entries.map((e) => {
        if (!e.game || !visible.has(e.key)) return e
        const selected = select && (e.selected || !taken.has(e.game.id))
        if (selected) taken.add(e.game.id)
        return { ...e, selected }
      }),
    )
  }
  const row = dialog?.entry
  const dismiss = () => setDialog(undefined)
  return (
    <>
      <h2>Vista previa</h2>
      <p>
        Selecciona una fila por juego. Se conservarán tus reseñas y partidas anteriores.
        {entries[0]?.steam && ' Se actualizarán los minutos y la última partida de Steam.'}
      </p>
      <p>Las partidas importadas podrían aparecer en Actividad y ser visibles para tus amigos.</p>
      <div className={s.tools}>
        <label>
          Buscar en la lista
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <label>
          Estado de partida
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Todos los estados</option>
            {statuses.map((key) => (
              <option key={key} value={key}>
                {statusLabels[key]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Coincidencias
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            {Object.entries(filters).map(([k, v]) => (
              <option key={k} value={k}>
                {v} ({k === 'all' ? entries.length : entries.filter((e) => kind(e) === k).length})
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={s.actions}>
        <Button variant="outline" disabled={!selectable.length} onClick={() => toggleAll(true)}>
          Seleccionar visibles
        </Button>
        <Button variant="outline" disabled={!selectable.length} onClick={() => toggleAll(false)}>
          Desmarcar visibles
        </Button>
      </div>
      <div className={s.bar}>
        <strong aria-live="polite">
          {chosen.length} de {entries.length}
        </strong>
        <Button disabled={!chosen.length} onClick={() => save(entries)}>
          Importar selección
        </Button>
        <Button variant="ghost" onClick={close}>
          Descartar
        </Button>
      </div>
      {!filtered.length && <p>No hay juegos con estos filtros.</p>}
      <WindowList items={filtered} id={(e) => e.key} estimate={166}>
        {(e) => (
          <article className={s.item} key={e.key}>
            {e.game?.cover && <a href={'/buscar/'+e.game.id} target="_blank" rel="noreferrer" aria-label={'Abrir ficha de '+e.game.title}><img src={e.game.cover} alt="" loading="lazy" width="56" height="74" /></a>}
            <div>
              <label>
                <input
                  type="checkbox"
                  checked={e.selected}
                  disabled={!e.game}
                  onChange={() => change({ ...e, selected: !e.selected })}
                />
                <strong>{e.game?.title ?? e.title}</strong>
              </label>
              {e.game && e.title !== e.game.title && <small>Original · {e.title}</small>}
              <p>
                {e.game ? e.game.release.slice(0, 4) || e.year : filters[kind(e)]} {summary(e)}
              </p>
              {e.game && !e.selected && ids.has(e.game.id) && (
                <small>Ya seleccionado en otra fila. Al marcar esta se sustituirá la anterior.</small>
              )}
              <div className={s.actions}>
                <Button size="small" variant="outline" onClick={() => setDialog({ entry: e, edit: false })}>
                  {e.game ? 'Cambiar juego' : 'Elegir juego'}
                </Button>
                {e.game && (
                  <Button size="small" variant="ghost" onClick={() => setDialog({ entry: e, edit: true })}>
                    Editar reseña
                  </Button>
                )}
              </div>
            </div>
          </article>
        )}
      </WindowList>
      {row &&
        (dialog.edit && row.game ? (
          <Dialog title={'Editar · ' + row.game.title} onCancel={dismiss}>
            <Form
              owner={owner}
              game={row.game}
              close={dismiss}
              previous={{ ...row.review, created_at: row.steam?.last ?? row.date }}
              onDraft={(draft) => {
                importedReview(owner, row.game!.id, draft, row.steam?.appId)
                change({ ...row, review: { ...draft, status: statusOf(draft.status)! } })
              }}
            />
          </Dialog>
        ) : (
          <Resolve entry={row} close={dismiss} choose={(game) => change({ ...row, game, selected: true })} />
        ))}
    </>
  )
}
