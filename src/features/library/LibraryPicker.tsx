import { useMemo, useState } from 'react'
import { IconCheck } from '@tabler/icons-react'
import { Art } from '../catalog/CatalogUI'
import { parseGame, type Row } from '../catalog/model'
import { Button } from '../../ui/Primitives'
import s from './library.module.css'

export function LibraryPicker({
  rows,
  selected,
  onChange,
  multiple = false,
}: {
  rows: Row[]
  selected: number[]
  onChange: (ids: number[]) => void
  multiple?: boolean
}) {
  const [needle, setNeedle] = useState('')
  const [limit, setLimit] = useState(40)
  const catalog = useMemo(() => rows.map((row) => parseGame(row.games)), [rows])
  const term = needle.trim().toLowerCase()
  const matches = catalog.filter((game) => game && game.title.toLowerCase().includes(term))
  return (
    <>
      <label>
        Buscar en mi biblioteca
        <input
          type="search"
          value={needle}
          onChange={(event) => {
            if (!multiple && selected.length) onChange([])
            setNeedle(event.target.value)
            setLimit(40)
          }}
        />
      </label>
      <fieldset className={s.picker}>
        <legend>{multiple ? 'Juegos · ' + selected.length + ' seleccionados' : 'Juego de la biblioteca'}</legend>
        {!matches.length && <p>No hay juegos disponibles.</p>}
        {matches.slice(0, limit).map(
          (g) =>
            g && (
              <label key={g.id} title={g.title}>
                <input
                  type={multiple ? 'checkbox' : 'radio'}
                  name="game"
                  aria-label={g.title}
                  value={g.id}
                  checked={selected.includes(g.id)}
                  onChange={(e) =>
                    onChange(
                      !multiple
                        ? [g.id]
                        : e.target.checked
                          ? [...selected, g.id]
                          : selected.filter((id) => id !== g.id),
                    )
                  }
                />
                <Art src={g.cover} />
                <IconCheck size={20} aria-hidden />
                <span data-cover-title={g.cover ? '' : undefined}>{g.title}</span>
              </label>
            ),
        )}
        {matches.length > limit && (
          <Button variant="outline" onClick={() => setLimit(limit + 40)}>
            Mostrar más
          </Button>
        )}
      </fieldset>
    </>
  )
}
