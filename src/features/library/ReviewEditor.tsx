import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { getBackend } from '../../data/backend'
import { useAccount } from '../account/AccountLayout'
import { Read, useRead } from '../catalog/CatalogUI'
import { str, statusLabels } from '../catalog/model'
import type { Game, Row } from '../catalog/model'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { friends, useLibraryAction } from './data'
import { gameReviews, removeReview, saveReview } from './reviewRepository'
import { StartReview, StatePicker, Ratings, Photos } from './ReviewFields'
import r from './review.module.css'
import { IconPencil, IconPlus, IconCalendar } from '@tabler/icons-react'
import { completionTypes, statusOf } from './reviewModel'
import type { Status } from './reviewModel'
import s from './library.module.css'

export function Form({
  onDraft,
  owner,
  game,
  previous: initial,
  initialStatus,
  close,
}: {
  onDraft?: (draft: Row) => void
  owner: string
  game: Game
  initialStatus?: Status
  previous?: Row
  close: () => void
}) {
  const [draftError, setDraftError] = useState('')
  const [previous] = useState(initial)
  const [id] = useState(() => str(previous?.id) || crypto.randomUUID())
  const [status, setStatus] = useState<Status>(statusOf(previous?.status) ?? initialStatus ?? 'playing')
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
      className={s.form + ' ' + r.editor}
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
      <StatePicker
        current={status}
        choose={(next) => {
          setStatus(next)
          setCompletion('none')
        }}
      />
      <div className={r.columns}>
        <fieldset className={s.part} disabled={!rated} hidden={!rated} aria-label="Datos de la partida">
          <Ratings scores={scores} change={setScores} />
          <div className={r.heading}>
            <strong>Partida</strong>
          </div>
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
              <input
                type="number"
                min="1"
                name="replay_number"
                required
                defaultValue={field('replay_number') || 1}
              />
            </label>
          )}
        </fieldset>
        <fieldset className={s.part} disabled={!details} hidden={!details} aria-label="Detalles de la reseña">
          <label>
            <span>
              <IconPencil size={18} aria-hidden /> Comentario
            </span>
            <textarea
              name="comment"
              rows={5}
              placeholder="¿Qué te llevas de esta partida?"
              defaultValue={field('comment')}
            />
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
              <Photos images={images} files={files} setImages={setImages} setFiles={setFiles} />
              <fieldset className={r.partners}>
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
            </>
          )}
        </fieldset>
      </div>
      <footer className={r.footer}>
        <label>
          <span>
            <IconCalendar size={17} aria-hidden /> Fecha de la reseña
          </span>{' '}
          <input type="date" name="review_date" defaultValue={field('review_date')} />
        </label>
        {previous?.created_at != null && <small>Fecha guardada · {field('created_at').slice(0, 10)}</small>}
        <div className={r.controls}>
          {draftError && <p role="alert">{draftError}</p>}
          {action.issue && <p role="alert">{action.issue}</p>}
          <div className={s.row}>
            <Button variant="outline" disabled={action.busy} onClick={close}>
              Cancelar
            </Button>
            <Button type="submit" disabled={action.busy}>
              {onDraft ? 'Aplicar cambios' : 'Guardar reseña'}
            </Button>
          </div>
        </div>
      </footer>
    </form>
  )
}

function Manage({ game, owner, close, start }: { game: Game; owner: string; close: () => void; start?: string }) {
  const query = useRead('library-game-reviews', [owner, game.id], (signal) => gameReviews(owner, game.id, signal))
  // Puede haber una entrada importada sin ninguna reseña.
  const entry = useRead(
    'library-entry',
    [owner, game.id],
    async (signal) => {
      const { data } = await getBackend()
        .from('user_games')
        .select('game_id')
        .eq('user_id', owner)
        .eq('game_id', game.id)
        .limit(1)
        .abortSignal(signal)
        .throwOnError()
      return data.length > 0
    },
    query.data?.length === 0,
  )
  const [initialStatus, choose] = useState<Status>()
  const [editing, setEditing] = useState<Row | null>()
  const [deleting, setDeleting] = useState<string>()
  const action = useLibraryAction(owner)
  if (editing !== undefined || initialStatus)
    return (
      <Form
        initialStatus={initialStatus}
        game={game}
        owner={owner}
        previous={editing ?? undefined}
        close={close}
      />
    )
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
  const initial =
    start === 'actual'
      ? query.data?.find((row) => statusOf(row.status) === 'playing')
      : start && query.data?.find((row) => row.id === start)
  if (initial) return <Form game={game} owner={owner} previous={initial} close={close} />
  return (
    <Read query={query}>
      {(list) => (
        <div className={s.form + ' ' + r.manage}>
          {list.length === 0 && (
            <>
              <strong>¿En qué punto estás?</strong>
              <StartReview choose={choose} />
            </>
          )}
          <Button onClick={() => setEditing(null)}>
            <IconPlus size={19} aria-hidden /> Nueva reseña
          </Button>
          {list.map((review) => (
            <section className={s.card + ' ' + r.existing} key={str(review.id)}>
              <strong>
                {statusLabels[str(review.status)]} · {str(review.created_at).slice(0, 10)}
              </strong>
              {str(review.comment) && <p>{str(review.comment)}</p>}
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
          {(list.length > 0 || entry.data) && (
            <Button variant="ghost" onClick={() => setDeleting('all')}>
              Retirar de mi biblioteca
            </Button>
          )}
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
      <Button onClick={() => setOpen(true)}>
        <IconPencil size={18} aria-hidden /> Registrar o editar partida
      </Button>
      {(open || start) && (
        <Dialog title={game.title + ' · Mi biblioteca'} onCancel={close}>
          <Manage game={game} owner={user.id} start={start} close={close} />
        </Dialog>
      )}
    </div>
  )
}
