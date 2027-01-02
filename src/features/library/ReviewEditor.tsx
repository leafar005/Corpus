import { detailStatusIcons } from '../catalog/detailStatus'
import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { getBackend } from '../../data/backend'
import { useAccount } from '../account/AccountLayout'
import { Read, useRead } from '../catalog/CatalogUI'
import { httpUrl, statusLabels, str } from '../catalog/model'
import type { Game, Row } from '../catalog/model'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { MediaImage } from '../../ui/MediaImage'
import { usePhotoPaste } from '../../ui/PhotoPaste'
import { friends, useLibraryAction } from './data'
import { removeReview, saveReview } from './reviewRepository'
import { ReviewMenu } from './ReviewMenu'
import { ReviewSummary, ReviewState } from './ReviewSummary'
import { StartReview, StatePicker, SubstatePicker, Ratings, Photos, maxReviewPhotos } from './ReviewFields'
import r from './review.module.css'
import { IconPencil, IconPlus, IconCalendar } from '@tabler/icons-react'
import { platforms } from './platforms'
import {
  completionOptionsFor,
  displayStatus,
  normalizedReviewStatus,
  statusOf,
  localDay,
  dateLimit,
  reviewStatus,
  discardsReviewData,
} from './reviewModel'
import type { Status } from './reviewModel'
import s from './library.module.css'

function Companions({
  owner,
  partners,
  setPartners,
}: {
  owner: string
  partners: string[]
  setPartners: (selected: string[]) => void
}) {
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const people = useRead('friend-list', [owner], (signal) => friends(owner, signal))
  return (
    <fieldset className={r.partners}>
      <legend>Compañeros</legend>
      <input
        type="search"
        aria-label="Buscar amigos"
        placeholder="Buscar amigos"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <Read query={people} shape="lines" pending={query || partners.length ? undefined : <></>}>
        {(list) => {
          if (!list.length) return query ? <p>No hay amistades disponibles.</p> : null
          const picked = list.filter((f) => partners.includes(f.id))
          const matches = query
            ? list.filter(
                (f) =>
                  !partners.includes(f.id) &&
                  [f.display_name, f.username].join(' ').toLowerCase().includes(query),
              )
            : []
          const visible = [...picked, ...matches.slice(0, 8)]
          return (
            <>
              {visible.length > 0 && (
                <div className={r.partnerList}>
                  {visible.map((friend) => {
                    const name = friend.display_name || friend.username || 'Amigo'
                    const avatar = httpUrl(friend.avatar_url)
                    return (
                      <label key={friend.id} className={r.partnerChip}>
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
                        />
                        {avatar ? (
                          <MediaImage src={avatar} alt="" className={r.partnerAvatar} loading="lazy" />
                        ) : (
                          <span className={r.partnerInitial} aria-hidden>
                            {(name[0] ?? '?').toUpperCase()}
                          </span>
                        )}
                        <span className={r.partnerName}>{name}</span>
                      </label>
                    )
                  })}
                </div>
              )}
              {matches.length > 8 && <p>Hay más resultados. Escribe el nombre para acotar la búsqueda.</p>}
              {!matches.length && query && <p>Sin más coincidencias.</p>}
            </>
          )
        }}
      </Read>
    </fieldset>
  )
}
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
  const { unlock } = useAccount()
  const [draftError, setDraftError] = useState('')
  const [previous] = useState(initial)
  const touched = useRef(new Set<string>())
  const [id] = useState(() => str(previous?.id) || crypto.randomUUID())
  const original = statusOf(previous?.status) ?? initialStatus ?? 'beaten'
  const initialState = normalizedReviewStatus(original) ?? 'beaten'
  const [status, setStatus] = useState<Status>(initialState)
  const [manual, setManual] = useState(str(previous?.review_date))
  const saved = localDay(str(previous?.created_at))
  const automatic = previous && status === initialState ? saved : localDay(new Date())
  const rawPlatform = str(previous?.platform)
  const initialPlatform = rawPlatform
    ? (platforms.find(
        (p) =>
          p.id.toLowerCase() === rawPlatform.toLowerCase() ||
          p.label.toLowerCase() === rawPlatform.toLowerCase(),
      )?.id ?? rawPlatform)
    : ''
  const seenPlatforms = new Set<string>()
  const options: string[] = []
  for (const item of [
    ...game.platforms,
    initialPlatform,
    ...platforms
      .filter((p) => !game.platforms.some((gp) => gp.toLowerCase() === p.label.toLowerCase()))
      .map((p) => p.id),
  ]) {
    if (!item) continue
    const key = item.toLowerCase()
    if (seenPlatforms.has(key)) continue
    seenPlatforms.add(key)
    options.push(item)
  }
  const [replay, setReplay] = useState(Boolean(previous?.is_replay))
  const [images, setImages] = useState<string[]>(
    Array.isArray(previous?.image_urls) ? previous.image_urls : [],
  )
  const [files, setFiles] = useState<File[]>([])
  const [scores, setScores] = useState<Row>({ ...previous })
  const [partners, setPartners] = useState<string[]>(
    Array.isArray(previous?.partner_ids) ? previous.partner_ids : [],
  )
  const [completion, setCompletion] = useState(
    original === 'completed'
      ? '100_percent'
      : original === 'on_hold'
        ? 'on_hold'
        : str(previous?.completion_type) || 'none',
  )
  const action = useLibraryAction(owner)
  const minimal = !onDraft && (status === 'wishlist' || status === 'to_play')
  const hasPlay = Boolean(onDraft) || !minimal
  const hasReview = Boolean(onDraft) || status === 'beaten' || status === 'abandoned'
  const confirmDiscard = !onDraft && discardsReviewData(previous, status)
  const paste = usePhotoPaste(photos => {
    touched.current.add('image_urls')
    setFiles(current => [...current, ...photos].slice(0, Math.max(0, maxReviewPhotos - images.length)))
  }, !!onDraft || !hasReview || action.busy)
  const subOptions = [...completionOptionsFor(status)]
  if (onDraft && subOptions.length > 0 && completion && !subOptions.includes(completion)) {
    subOptions.push(completion)
  }
  const markTouched = (event: React.FormEvent<HTMLFieldSetElement>) => {
    const target = event.target
    if (
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLInputElement
    ) {
      if (target.name) touched.current.add(target.name)
    }
  }
  function field(key: string) {
    return previous?.[key] == null ? '' : String(previous[key])
  }
  return (
    <form
      className={s.form + ' ' + r.editor}
      data-minimal={minimal || undefined}
      data-status={status}
      onPaste={paste.onPaste}
      onSubmit={(event) => {
        event.preventDefault()
        const draft: Row = {
          ...previous,
          ...Object.fromEntries(new FormData(event.currentTarget)),
          status,
          review_date: manual,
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
        void action.run(async () => {
          const result = await saveReview(owner, game, draft, id, files, previous, touched.current)
          if (result.awards.length) unlock(result.awards)
          return result.message
        }, close)
      }}
    >
      <StatePicker
        current={status}
        choose={(next) => {
          setStatus(next)
          setCompletion('none')
        }}
      />
      {subOptions.length > 0 && (
        <SubstatePicker
          legend={status === 'playing' ? 'Modo de juego' : 'Tipo de completado'}
          options={subOptions}
          current={completion}
          choose={setCompletion}
        />
      )}
      {minimal && (
        <div className={r.collectionCard} data-state={status}>
          {game.cover && <MediaImage src={game.cover} alt="" className={r.collectionCover} />}
          <div className={r.collectionBody}>
            <strong>
              {status === 'wishlist' ? 'Guardado en tu Wishlist' : 'Guardado en Por jugar'}
            </strong>
            <p>
              {status === 'wishlist'
                ? 'Este estado solo añade el juego a tu lista de deseos. Cambia a Jugando, Terminado o Abandonado para registrar tu partida o escribir una reseña.'
                : 'Este estado guarda el juego en tu cola pendiente. Cambia a Jugando para registrar progreso o a Terminado o Abandonado para puntuarlo y reseñarlo.'}
            </p>
          </div>
        </div>
      )}
      <div className={r.columns}>
        <div className={r.column}>
          <fieldset className={s.part} disabled={!hasReview} hidden={!hasReview} aria-label="Puntuación de la reseña">
            <Ratings scores={scores} change={setScores} />
          </fieldset>
          <fieldset className={s.part} disabled={!hasPlay} hidden={!hasPlay} aria-label="Datos de la partida" onChange={markTouched}>
            <div className={r.heading}>
              <strong>Partida</strong>
            </div>
            <div className={s.fields}>
              <label>
                Plataforma
                <select name="platform" defaultValue={initialPlatform}>
                  <option value="">Sin especificar</option>
                  {options.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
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
            </div>
            <div className={r.dateFields}>
              <label>
                Inicio de partida
                <input
                  type="date"
                  min="2000-01-01"
                  max={dateLimit(365)}
                  name="played_from"
                  defaultValue={field('played_from')}
                />
              </label>
              <label>
                Fin de partida
                <input
                  type="date"
                  min="2000-01-01"
                  max={dateLimit(365)}
                  name="played_until"
                  defaultValue={field('played_until')}
                />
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
        </div>
        <div className={r.column}>
          <fieldset className={s.part} disabled={!hasReview} hidden={!hasReview} aria-label="Detalles de la reseña" onChange={markTouched}>
            <label>
              <span>
                <IconPencil size={18} aria-hidden /> Comentario
              </span>
              <textarea
                name="comment"
                rows={5}
                placeholder="¿Qué te llevas de esta partida?"
                defaultValue={field('comment')}
                ref={(el) => {
                  if (!el) return
                  el.style.height = '0px'
                  el.style.height = Math.min(Math.max(el.scrollHeight, 120), 256) + 'px'
                }}
                onInput={(e) => {
                  const el = e.currentTarget
                  el.style.height = '0px'
                  el.style.height = Math.min(Math.max(el.scrollHeight, 120), 256) + 'px'
                }}
              />
            </label>
            {!onDraft && (
              <Photos images={images} files={files}
                setImages={next => { touched.current.add('image_urls'); setImages(next) }}
                setFiles={next => { touched.current.add('image_urls'); setFiles(next) }} />
            )}
          </fieldset>
          {!onDraft && (
            <fieldset className={s.part} disabled={!hasPlay} hidden={!hasPlay} aria-label="Compañeros de partida">
              <Companions owner={owner} partners={partners}
                setPartners={next => { touched.current.add('partner_ids'); setPartners(next) }} />
            </fieldset>
          )}
        </div>
      </div>
      <footer className={r.footer}>
        <label>
          <span>
            <IconCalendar size={17} aria-hidden /> Fecha de la reseña
          </span>{' '}
          <input
            type="date"
            name="review_date"
            min="1970-01-01"
            max={dateLimit(1)}
            value={manual || automatic}
            onChange={(e) => setManual(e.target.value)}
          />
        </label>
        {manual ? (
          <Button variant="ghost" onClick={() => setManual('')}>
            Restablecer fecha
          </Button>
        ) : (
          saved && <small>Fecha guardada · {saved}</small>
        )}
        <div className={r.controls}>
          {confirmDiscard && (
            <label key={status}>
              <input type="checkbox" required />
              {status === 'playing'
                ? 'Acepto borrar la puntuación, el comentario y las fotos al pasar a Jugando.'
                : `Acepto borrar los datos de la partida, la puntuación, el comentario, las fotos y los compañeros al pasar a ${statusLabels[status]}.`}
            </label>
          )}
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

type ReviewAction =
  | { type: 'start' }
  | { type: 'form'; previous?: Row; status?: Status }
  | { type: 'list' }
  | { type: 'delete'; rows: Row[]; all: boolean }

function Manage({
  game,
  owner,
  reviews,
  initial,
  close,
}: {
  game: Game
  owner: string
  reviews: Row[]
  initial: ReviewAction
  close: () => void
}) {
  // Conserva la versión que se abrió aunque se actualice la ficha durante la edición o confirmación.
  const [view, show] = useState(initial)
  const action = useLibraryAction(owner)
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
    view.type === 'start',
  )
  if (view.type === 'form')
    return (
      <Dialog key="form" title={game.title + (view.previous ? ' · Editar reseña' : ' · Añadir reseña')} onCancel={close}>
        <Form initialStatus={view.status} game={game} owner={owner} previous={view.previous} close={close} />
      </Dialog>
    )
  if (view.type === 'delete') {
    const cancel = () => {
      if (action.busy) return
      if (view.all) close()
      else show({ type: 'list' })
    }
    return (
      <Dialog key="delete" title={view.all ? 'Borrar juego' : 'Eliminar reseña'} onCancel={cancel}>
        <p>
          {view.all
            ? `¿Eliminar «${game.title}» de tu biblioteca? Se borrarán todas tus reseñas y rejugadas de este juego.`
            : '¿Eliminar esta reseña? Al borrar la última también se retira el juego de tu biblioteca.'}
        </p>
        {action.issue && <p role="alert">{action.issue}</p>}
        <div className={s.row}>
          <Button variant="outline" disabled={action.busy} onClick={cancel}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            disabled={action.busy}
            onClick={() => void action.run(() => removeReview(owner, game.id, view.rows, view.all), close)}
          >
            Confirmar eliminación
          </Button>
        </div>
      </Dialog>
    )
  }
  return (
    <Dialog title={game.title + (view.type === 'list' ? ' · Mis reseñas' : ' · Mi biblioteca')} onCancel={close}>
      <div className={s.form + ' ' + r.manage}>
        {view.type === 'start' ? (
          <>
            <strong>¿En qué punto estás?</strong>
            <StartReview choose={(status) => show({ type: 'form', status })} />
            <Button onClick={() => show({ type: 'form' })}>
              <IconPlus size={19} aria-hidden /> Nueva reseña
            </Button>
            {entry.data && (
              <Button variant="ghost" onClick={() => show({ type: 'delete', all: true, rows: [] })}>
                Retirar de mi biblioteca
              </Button>
            )}
          </>
        ) : (
          reviews.map((review) => (
            <section className={s.card + ' ' + r.existing} key={str(review.id)}>
              <strong>
                <ReviewState review={review} /> · {localDay(str(review.created_at))}
              </strong>
              <ReviewSummary review={review} variant="compact" />
              {str(review.comment) && <p>{str(review.comment)}</p>}
              <div className={s.row}>
                <Button variant="outline" onClick={() => show({ type: 'form', previous: review })}>
                  Editar reseña
                </Button>
                <Button variant="outline" onClick={() => show({ type: 'delete', all: false, rows: [review] })}>
                  Eliminar reseña
                </Button>
              </div>
            </section>
          ))
        )}
        <Button variant="ghost" onClick={close}>
          Cerrar
        </Button>
      </div>
    </Dialog>
  )
}

export function ReviewEditor({ game, reviews }: { game: Game; reviews: Row[] }) {
  const { user } = useAccount()
  const [params, update] = useSearchParams()
  const [open, setOpen] = useState<ReviewAction>()
  const start = params.get('editar')
  const latest = reviews[0]
  const target = start === 'actual' ? latest : start && reviews.find((row) => row.id === start)
  const initial: ReviewAction | undefined = start
    ? target ? { type: 'form', previous: target } : { type: latest ? 'list' : 'start' }
    : open
  const close = () => {
    setOpen(undefined)
    if (start) {
      const next = new URLSearchParams(params)
      next.delete('editar')
      update(next, { replace: true, preventScrollReset: true })
    }
  }
  if (game.id < 0 && game.steam !== -game.id) return null
  const code = displayStatus(latest?.status, latest?.completion_type)
  const StatusIcon = code ? detailStatusIcons[code] : IconPlus
  const label = latest ? reviewStatus(latest) || 'Editar reseña' : 'Añadir a biblioteca'
  return (
    <div className={r.actions}>
      <Button
        onClick={() => setOpen(latest ? { type: 'form', previous: latest } : { type: 'start' })}
        data-state={code}
        title={latest ? 'Editar última reseña' : 'Añadir a biblioteca'}
        aria-label={label + ' · Registrar o editar partida'}
      >
        <StatusIcon size={19} aria-hidden /> {label}
      </Button>
      {latest && (
        <ReviewMenu
          add={() => setOpen({ type: 'form' })}
          edit={() => setOpen(reviews.length > 1 ? { type: 'list' } : { type: 'form', previous: latest })}
          remove={() => setOpen({ type: 'delete', all: true, rows: reviews })}
        />
      )}
      {initial && (
        <Manage game={game} owner={user.id} reviews={reviews} initial={initial} close={close} />
      )}
    </div>
  )
}
