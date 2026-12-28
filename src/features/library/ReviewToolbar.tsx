import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { PageBar } from '../../ui/BackButton'
import { IconEdit, IconTrash } from '@tabler/icons-react'
import { Dialog } from '../../ui/Dialog'
import { Button } from '../../ui/Primitives'
import { useCatalogTab } from '../catalog/CatalogUI'
import { str, type Row } from '../catalog/model'
import { useLibraryAction } from './data'
import { uuid } from './profileModel'
import { removeReview } from './reviewRepository'
import s from './toolbar.module.css'

export function ReviewToolbar({
  owner,
  review,
  caption,
  groupItem = false,
  inline = false,
}: {
  caption?: string
  owner?: string
  review?: Row | null
  groupItem?: boolean
  inline?: boolean
}) {
  const navigate = useNavigate()
  const tab = useCatalogTab()
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(tab, { replace: true }))
  const id = str(review?.id)
  const game = Number(review?.game_id)
  const editable =
    owner && owner === review?.user_id && uuid.test(id) && Number.isSafeInteger(game) && game !== 0
  if ((groupItem || inline) && !editable) return null
  const actions = editable && (
    <div className={s.tools}>
      <Actions owner={owner} id={id} game={game} review={review} afterDelete={inline ? undefined : back} />
    </div>
  )
  if (groupItem || inline) return actions
  return <PageBar caption={caption} fallback={tab}>{actions}</PageBar>
}

function Actions({
  owner,
  id,
  review,
  game,
  afterDelete,
}: {
  owner: string
  id: string
  review: Row
  game: number
  afterDelete?: () => void
}) {
  const tab = useCatalogTab()
  const [params] = useSearchParams()
  const edit = new URLSearchParams(params)
  edit.set('editar', id)
  const action = useLibraryAction(owner)
  const [confirm, setConfirm] = useState<Row>()
  const cancel = () => {
    if (!action.busy) setConfirm(undefined)
  }
  return (
    <>
      <Link
        aria-label="Editar reseña"
        title="Editar reseña"
        replace={!afterDelete}
        preventScrollReset
        to={afterDelete ? tab + '/' + game + '?editar=' + id : '?' + edit}
      >
        <IconEdit size={21} aria-hidden />
      </Link>
      <button
        type="button"
        className={s.remove}
        aria-label="Eliminar reseña"
        title="Eliminar reseña"
        onClick={() => setConfirm(review)}
      >
        <IconTrash size={21} aria-hidden />
      </button>
      {confirm && (
        <Dialog title="Eliminar reseña" onCancel={cancel}>
          <p>¿Eliminar esta reseña? Si es la última, el juego también se retirará de tu biblioteca.</p>
          {action.issue && <p role="alert">{action.issue}</p>}
          <div className={s.confirm}>
            <Button variant="outline" disabled={action.busy} onClick={cancel}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={action.busy}
              onClick={() => void action.run(() => removeReview(owner, game, [confirm], false), afterDelete ?? cancel)}
            >
              Confirmar eliminación
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}
