import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { parseGame, str } from '../catalog/model'
import type { Row } from '../catalog/model'
import { Read, useCatalogTab, useRead } from '../catalog/CatalogUI'
import { useAccount } from '../account/AccountLayout'
import { library, useLibraryAction } from './data'
import { changeBox, putBoxes, shelf } from './collections'
import { platforms } from './platforms'
import s from './library.module.css'

function Platform({ initial }: { initial?: string }) {
  return (
    <label>
      Plataforma
      <select name="platform" defaultValue={initial || platforms[0]?.id}>
        {initial && !platforms.some((p) => p.id === initial) && <option>{initial}</option>}
        {platforms.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Shelf({ owner }: { owner: string }) {
  const mine = useAccount().user?.id === owner
  const tab = useCatalogTab()
  const boxes = useRead('shelf', [owner], (signal) => shelf(owner, signal))
  const [dialog, setDialog] = useState<Row | 'add'>()
  const [needle, setNeedle] = useState('')
  const [selected, setSelected] = useState<number[]>([])
  const [limit, setLimit] = useState(50)
  const [remove, setRemove] = useState(false)
  const [covers, setCovers] = useState(false)
  const games = useRead('library', [owner], (signal) => library(owner, signal), dialog === 'add')
  const action = useLibraryAction(owner)
  const close = () => {
    setDialog(undefined)
    setRemove(false)
    setSelected([])
    setNeedle('')
    setLimit(50)
  }
  return (
    <section className={s.group}>
      <h2>Estantería</h2>
      <div className={s.row}>
        <Button variant="outline" aria-pressed={covers} onClick={() => setCovers(!covers)}>
          {covers ? 'Ver lomos' : 'Ver carátulas'}
        </Button>
        {mine && <Button onClick={() => setDialog('add')}>Añadir juegos a la estantería</Button>}
      </div>
      <Read query={boxes}>
        {(list) =>
          list.length ? (
            <div className={s.shelf}>
              {list.map((row) => {
                const g = parseGame(row.games)
                if (!g) return null
                const p = platforms.find((opt) => opt.id === row.platform_name)
                const title = g.title + ' · ' + str(row.platform_name)
                const height = p?.height ?? 183
                if (covers)
                  return (
                    <div
                      key={g.id + ':' + row.platform_name}
                      className={s.box}
                      style={{ width: Math.min(155, height), backgroundColor: p?.color ?? '#424242' }}
                    >
                      <button type="button" aria-label={title} onClick={() => setDialog(row)}>
                        {p?.short ?? str(row.platform_name)} · Editar
                      </button>
                      <Link to={tab + '/' + g.id} title={g.title}>
                        {g.cover && <img src={g.cover} alt="" loading="lazy" />}
                        <span data-cover-title={g.cover ? '' : undefined}>{g.title}</span>
                      </Link>
                    </div>
                  )
                return (
                  <button
                    key={g.id + ':' + row.platform_name}
                    type="button"
                    className={s.spine}
                    aria-label={title}
                    onClick={() => setDialog(row)}
                    style={{
                      height: height * 1.5,
                      width: Math.max(26, (p?.spine ?? 14) * 1.9),
                      backgroundColor: p?.color ?? '#424242',
                    }}
                  >
                    <span>{title}</span>
                  </button>
                )
              })}
            </div>
          ) : (
            <p>La estantería está vacía.</p>
          )
        }
      </Read>
      {dialog && (
        <Dialog
          title={dialog === 'add' ? 'Añadir juegos' : (parseGame(dialog.games)?.title ?? 'Edición')}
          onCancel={close}
        >
          <form
            className={s.form}
            onSubmit={(event) => {
              event.preventDefault()
              const platform = String(new FormData(event.currentTarget).get('platform') ?? '')
              void action.run(
                () =>
                  dialog === 'add'
                    ? putBoxes(owner, selected, platform)
                    : changeBox(
                        owner,
                        Number(dialog.game_id),
                        str(dialog.platform_name),
                        remove ? null : platform,
                        boxes.data ?? [],
                      ),
                close,
              )
            }}
          >
            {dialog === 'add' ? (
              <>
                <label>
                  Buscar en mi biblioteca
                  <input
                    value={needle}
                    onChange={(e) => {
                      setNeedle(e.target.value)
                      setLimit(50)
                    }}
                  />
                </label>
                <Read query={games}>
                  {(list) => {
                    const matches = list
                      .map((row) => parseGame(row.games))
                      .filter((g) => g && g.id > 0 && g.title.toLowerCase().includes(needle.toLowerCase()))
                    return (
                      <fieldset>
                        <legend>Juegos · {selected.length} seleccionados</legend>
                        {matches.slice(0, limit).map(
                          (g) =>
                            g && (
                              <label key={g.id}>
                                <input
                                  type="checkbox"
                                  checked={selected.includes(g.id)}
                                  onChange={(e) =>
                                    setSelected(
                                      e.target.checked
                                        ? [...selected, g.id]
                                        : selected.filter((id) => id !== g.id),
                                    )
                                  }
                                />
                                {g.title}
                              </label>
                            ),
                        )}
                        {!matches.length && <p>No hay juegos disponibles con ese título.</p>}
                        {matches.length > limit && (
                          <Button variant="outline" onClick={() => setLimit(limit + 50)}>
                            Mostrar más
                          </Button>
                        )}
                      </fieldset>
                    )
                  }}
                </Read>
              </>
            ) : (
              <Link to={tab + '/' + dialog.game_id}>Ver ficha</Link>
            )}
            {mine && (
              <>
                {!remove && <Platform initial={dialog === 'add' ? undefined : str(dialog.platform_name)} />}
                {dialog !== 'add' && (
                  <label>
                    <input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} />{' '}
                    Retirar esta edición
                  </label>
                )}
                <Button type="submit" disabled={action.busy || (dialog === 'add' && !selected.length)}>
                  {remove ? 'Confirmar retirada' : 'Guardar estantería'}
                </Button>
              </>
            )}
            {action.issue && <p role="alert">{action.issue}</p>}
            <Button variant="outline" onClick={close}>
              Cerrar
            </Button>
          </form>
        </Dialog>
      )}
    </section>
  )
}
