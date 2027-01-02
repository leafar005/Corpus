import { useId, useRef, useState } from 'react'
import { IconCheck } from '@tabler/icons-react'
import { Art } from '../catalog/CatalogUI'
import type { Game } from '../catalog/model'
import { Button } from '../../ui/Primitives'
import { LoadMore } from '../../ui/LoadMore'
import s from './library.module.css'

export function LibraryPicker({
  catalog,
  selected,
  onChange,
  multiple = false,
  disabled,
  hint,
}: {
  catalog: Game[]
  selected: number[]
  onChange: (ids: number[]) => void
  multiple?: boolean
  disabled?: (id: number) => boolean
  hint?: (id: number) => string
}) {
  const hintId = useId()
  const picker = useRef<HTMLFieldSetElement>(null)
  const [needle, setNeedle] = useState('')
  const [limit, setLimit] = useState(40)
  const term = needle.trim().toLowerCase()
  const matches = catalog.filter((game) => game.title.toLowerCase().includes(term))
  const available = disabled ? matches.filter((game) => !disabled(game.id)) : matches
  return (
    <>
      <label>
        Buscar en mi biblioteca
        <input
          type="search"
          placeholder="Buscar en tu biblioteca…"
          value={needle}
          onChange={(event) => {
            if (!multiple && selected.length) onChange([])
            setNeedle(event.target.value)
            setLimit(40)
          }}
        />
      </label>
      {multiple && (
        <div className={s.row}>
          <Button
            variant="outline"
            disabled={!available.length}
            onClick={() => onChange([...new Set([...selected, ...available.map((g) => g.id)])])}
          >
            Seleccionar visibles ({available.length})
          </Button>
          <Button variant="ghost" disabled={!selected.length} onClick={() => onChange([])}>
            Limpiar
          </Button>
        </div>
      )}
      <fieldset ref={picker} className={s.picker}>
        <legend>
          {multiple
            ? selected.length + (selected.length === 1 ? ' juego seleccionado' : ' juegos seleccionados')
            : 'Juego de la biblioteca'}
        </legend>
        {!matches.length && <p>No hay juegos disponibles.</p>}
        {matches.slice(0, limit).map((g) => (
          <label key={g.id} title={[g.title, hint?.(g.id)].filter(Boolean).join(' · ')}>
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name="game"
              aria-label={g.title}
              aria-describedby={hint?.(g.id) ? hintId + g.id : undefined}
              value={g.id}
              disabled={disabled?.(g.id)}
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
            {hint?.(g.id) && <small id={hintId + g.id} className={s.edition}>{hint(g.id)}</small>}
            <span data-cover-title={g.cover ? '' : undefined}>{g.title}</span>
          </label>
        ))}
        <LoadMore
          hasMore={matches.length > limit}
          count={limit}
          root={picker}
          onLoadMore={() => setLimit((prev) => prev + 40)}
        />
      </fieldset>
    </>
  )
}
