import { useState } from 'react'
import { getBackend } from '../../data/backend'
import { Dialog } from '../../ui/Dialog'
import { Button } from '../../ui/Primitives'
import { assertOwner, useLibraryAction } from './data'

async function clear(owner: string) {
  const db = getBackend()
  for (;;) {
    await assertOwner(owner)
    const { data } = await db.from('reviews').select('id').eq('user_id', owner).limit(50).throwOnError()
    if (!data.length) break
    const removed = await db
      .from('reviews')
      .delete()
      .eq('user_id', owner)
      .in(
        'id',
        data.map((row) => row.id),
      )
      .select('id')
      .throwOnError()
    if (!removed.data.length) throw new Error('No se pudo completar el vaciado.')
  }
  for (;;) {
    await assertOwner(owner)
    const { data } = await db.from('user_games').select('game_id').eq('user_id', owner).limit(50).throwOnError()
    if (!data.length) break
    const removed = await db
      .from('user_games')
      .delete()
      .eq('user_id', owner)
      .in(
        'game_id',
        data.map((row) => row.game_id),
      )
      .select('game_id')
      .throwOnError()
    if (!removed.data.length) throw new Error('No se pudo completar el vaciado.')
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
          <p>Se eliminarán todas tus reseñas y los juegos de tu biblioteca. Esta acción es irreversible.</p>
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
