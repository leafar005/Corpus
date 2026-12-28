import { gameReviews, removeReview } from './reviewRepository'
import { useState } from 'react'
import { getBackend } from '../../data/backend'
import { Dialog } from '../../ui/Dialog'
import { Button } from '../../ui/Primitives'
import { assertOwner, useLibraryAction } from './data'

async function clear(owner: string) {
  const db = getBackend()
  const controller = new AbortController()
  for (const table of ['reviews', 'user_games'] as const) {
    for (;;) {
      await assertOwner(owner)
      const { data } = await db.from(table).select('game_id').eq('user_id', owner).limit(50).throwOnError()
      if (!data.length) break
      for (const id of new Set(data.map(row => row.game_id))) {
        const snapshots = await gameReviews(owner, id, controller.signal)
        await removeReview(owner, id, snapshots, true)
      }
    }
  }
}

export default function DebugClear({ owner }: { owner: string }) {
  const [open, setOpen] = useState(false)
  const { busy, issue, run } = useLibraryAction(owner)
  function close() {
    if (!busy) setOpen(false)
  }
  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Vaciar biblioteca de esta cuenta
      </Button>
      {open && (
        <Dialog title="Vaciar biblioteca" onCancel={close}>
          <p>Se eliminarán todas tus reseñas y los juegos de tu biblioteca. Se quitarán los puestos del Hall of Fame. Las ediciones físicas y las colecciones se conservarán. Esta acción es irreversible.</p>
          {issue && <p role="alert">{issue}</p>}
          <Button
            variant="danger"
            disabled={busy}
            onClick={() =>
              void run(
                () => clear(owner),
                () => setOpen(false),
              )
            }
          >
            Confirmar vaciado
          </Button>
          <Button variant="outline" disabled={busy} onClick={close}>
            Cancelar
          </Button>
        </Dialog>
      )}
    </>
  )
}
