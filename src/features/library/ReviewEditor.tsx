import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAccount } from '../account/AccountLayout'
import { Read, useRead } from '../catalog/CatalogUI'
import { str, statusLabels } from '../catalog/model'
import type { Game, Row } from '../catalog/model'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { friends, useLibraryAction } from './data'
import { gameReviews, removeReview, saveReview } from './reviewRepository'
import { completionTypes, effectiveRating, statusOf, statuses, subratings } from './reviewModel'
import type { Status } from './reviewModel'
import s from './library.module.css'

export function Form({
  onDraft,
  owner,
  game,
  previous: initial,
  close,
}: {
  onDraft?: (draft: Row) => void
  owner: string
  game: Game
  previous?: Row
  close: () => void
}) {
  const [draftError, setDraftError] = useState('')
  const [previous] = useState(initial)
  const [id] = useState(() => str(previous?.id) || crypto.randomUUID())
  const [status, setStatus] = useState<Status>(statusOf(previous?.status) ?? 'playing')
  const [replay, setReplay] = useState(Boolean(previous?.is_replay))
  const [images, setImages] = useState<string[]>(Array.isArray(previous?.image_urls) ? previous.image_urls : [])
  const [files, setFiles] = useState<File[]>([])
  const [scores, setScores] = useState<Row>({ ...previous })
  const [partners, setPartners] = useState<string[]>(
    Array.isArray(previous?.partner_ids) ? previous.partner_ids : [],
  )
  const [completion, setCompletion] = useState(str(previous?.completion_type) || 'none')
  const action = useLibraryAction(owner)
  const people = useRead('friend-list', [owner], (signal) => friends(owner, signal), !onDraft)
  const rated = !!onDraft || (status !== 'wishlist' && status !== 'to_play')
  const details = rated || (status === 'to_play' && Boolean(previous))
  const scoreKeys =
    status === 'playing'
      ? ['none', 'endless', 'on_hold']
      : status === 'beaten'
        ? ['none', 'story', 'story_extras', '100_percent']
        : ['none']
  if (completion && !scoreKeys.includes(completion)) scoreKeys.push(completion)
  function field(key: string) {
    return previous?.[key] == null ? '' : String(previous[key])
  }
  return (
    <form
      className={s.form}
      onSubmit={(event) => {
        event.preventDefault()
        const draft: Row = {
          ...previous,
          ...Object.fromEntries(new FormData(event.currentTarget)),
          status,
          completion_type: completion,
          is_replay: replay,
          image_urls: images,
          partner_ids: partners,
        }
        if (onDraft) {
          try {
            onDraft(draft)
          } catch (e) {
            setDraftError(e instanceof Error ? e.message : 'Revisa los datos.')
          }
          return
        }
        void action.run(() => saveReview(owner, game, draft, id, files, previous), close)
      }}
    >
      <label>
        Estado
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as Status)
            setCompletion('none')
          }}
        >
          {statuses.map((k) => (
            <option key={k} value={k}>
              {statusLabels[k]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Fecha de la reseña <input name="review_date" type="date" defaultValue={field('review_date')} />
      </label>
      {previous?.created_at != null && <small>Fecha guardada · {field('created_at').slice(0, 10)}</small>}
      <fieldset className={s.part} disabled={!rated} hidden={!rated} aria-label="Datos de la partida">
        <fieldset>
          <legend>Puntuación</legend>
          <div className={s.fields}>
            {Object.entries({ rating: 'Nota global', ...subratings }).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  step="any"
                  min="1"
                  max="10"
                  name={key}
                  value={scores[key] == null ? '' : String(scores[key])}
                  onChange={(event) => setScores({ ...scores, [key]: event.target.value })}
                />
              </label>
            ))}
          </div>
          <output>
            Nota efectiva ·{' '}
            {effectiveRating(scores)?.toLocaleString('es-ES', { maximumFractionDigits: 2 }) ?? 'Sin nota'}
          </output>
        </fieldset>
        <div className={s.fields}>
          <label>
            Tipo de partida
            <select value={completion} onChange={(e) => setCompletion(e.target.value)}>
              {scoreKeys.map((k) => (
                <option key={k} value={k}>
                  {completionTypes[k] ?? k}
                </option>
              ))}
            </select>
          </label>
          <label>
            Progreso (%)
            <input
              type="number"
              min="0"
              max="100"
              name="progress_percent"
              defaultValue={field('progress_percent')}
            />
          </label>
          <label>
            Inicio de partida
            <input type="date" name="played_from" defaultValue={field('played_from')} />
          </label>
          <label>
            Fin de partida
            <input type="date" name="played_until" defaultValue={field('played_until')} />
          </label>
        </div>
        <label>
          <input type="checkbox" checked={replay} onChange={(e) => setReplay(e.target.checked)} /> Rejugada
        </label>
        {replay && (
          <label>
            Número de rejugada
            <input type="number" min="1" name="replay_number" required defaultValue={field('replay_number') || 1} />
          </label>
        )}
      </fieldset>
      <fieldset className={s.part} disabled={!details} hidden={!details} aria-label="Detalles de la reseña">
        <label>
          Comentario
          <textarea name="comment" rows={3} defaultValue={field('comment')} />
        </label>
        <div className={s.fields}>
          <label>
            Plataforma
            <input name="platform" list="plataformas-juego" defaultValue={field('platform')} />
            <datalist id="plataformas-juego">
              {game.platforms.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </datalist>
          </label>
          <label>
            Horas jugadas
            <input
              type="number"
              min="0"
              step="any"
              name="play_time_hours"
              defaultValue={field('play_time_hours')}
            />
          </label>
        </div>
        {!onDraft && (
          <>
            <fieldset>
              <legend>Compañeros de partida</legend>
              <Read query={people}>
                {(list) =>
                  list.length ? (
                    list.map((friend) => (
                      <label key={friend.id}>
                        <input
                          type="checkbox"
                          checked={partners.includes(friend.id)}
                          onChange={(e) =>
                            setPartners(
                              e.target.checked
                                ? [...partners, friend.id]
                                : partners.filter((id) => id !== friend.id),
                            )
                          }
                        />{' '}
                        {friend.display_name || friend.username}
                      </label>
                    ))
                  ) : (
                    <p>No hay amistades disponibles.</p>
                  )
                }
              </Read>
            </fieldset>
            <label>
              Añadir fotos
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
              />
            </label>
            {images.map((url, i) => (
              <div key={url} className={s.row}>
                <img width="72" src={url} alt={'Foto ' + (i + 1)} />
                <Button variant="outline" onClick={() => setImages(images.filter((v) => v !== url))}>
                  Quitar foto {i + 1}
                </Button>
              </div>
            ))}
          </>
        )}
      </fieldset>
      {draftError && <p role="alert">{draftError}</p>}
      {action.issue && <p role="alert">{action.issue}</p>}
      <div className={s.row}>
        <Button type="submit" disabled={action.busy}>
          {onDraft ? 'Aplicar cambios' : 'Guardar reseña'}
        </Button>
        <Button variant="outline" disabled={action.busy} onClick={close}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}

function Manage({ game, owner, close, start }: { game: Game; owner: string; close: () => void; start?: string }) {
  const query = useRead('library-game-reviews', [owner, game.id], (signal) => gameReviews(owner, game.id, signal))
  const [editing, setEditing] = useState<Row | null>()
  const [deleting, setDeleting] = useState<string>()
  const action = useLibraryAction(owner)
  if (editing !== undefined) return <Form game={game} owner={owner} previous={editing ?? undefined} close={close} />
  if (deleting)
    return (
      <div className={s.form}>
        <p>
          {deleting === 'all'
            ? '¿Retirar este juego y todas sus reseñas de tu biblioteca?'
            : '¿Eliminar esta reseña? Al borrar la última también se retira de tu biblioteca.'}
        </p>
        {action.issue && <p role="alert">{action.issue}</p>}
        <div className={s.row}>
          <Button
            variant="danger"
            disabled={action.busy}
            onClick={() =>
              void action.run(() => removeReview(owner, game.id, deleting === 'all' ? undefined : deleting), close)
            }
          >
            Confirmar eliminación
          </Button>
          <Button variant="outline" disabled={action.busy} onClick={() => setDeleting(undefined)}>
            Cancelar
          </Button>
        </div>
      </div>
    )
  const initial = start === 'actual'
    ? query.data?.find(row => statusOf(row.status) === 'playing')
    : start && query.data?.find(row => row.id === start)
  if (initial) return <Form game={game} owner={owner} previous={initial} close={close} />
  return (
    <Read query={query}>
      {(list) => (
        <div className={s.form}>
          <Button onClick={() => setEditing(null)}>Nueva reseña</Button>
          {list.map((review) => (
            <section className={s.card} key={str(review.id)}>
              <strong>
                {statusLabels[str(review.status)]} · {str(review.created_at).slice(0, 10)}
              </strong>
              <p>{str(review.comment)}</p>
              <div className={s.row}>
                <Button variant="outline" onClick={() => setEditing(review)}>
                  Editar reseña
                </Button>
                <Button variant="outline" onClick={() => setDeleting(str(review.id))}>
                  Eliminar reseña
                </Button>
              </div>
            </section>
          ))}
          <Button variant="outline" onClick={() => setDeleting('all')}>
            Retirar de mi biblioteca
          </Button>
          <Button variant="ghost" onClick={close}>
            Cerrar
          </Button>
        </div>
      )}
    </Read>
  )
}
export function ReviewEditor({ game }: { game: Game }) {
  const { user } = useAccount()
  const [params, update] = useSearchParams()
  const start = params.get('editar') ?? undefined
  const [open, setOpen] = useState(false)
  const close = () => {
    setOpen(false)
    if (start) {
      const next = new URLSearchParams(params)
      next.delete('editar')
      update(next, { replace: true })
    }
  }
  if (!user) return <Link to="/cuenta/entrar">Iniciar sesión para registrar el juego</Link>
  if (game.id < 0) return null
  return (
    <div>
      <Button onClick={() => setOpen(true)}>Registrar o editar partida</Button>
      {(open || start) && (
        <Dialog title={game.title + ' · Mi biblioteca'} onCancel={close}>
          <Manage game={game} owner={user.id} start={start} close={close} />
        </Dialog>
      )}
    </div>
  )
}
