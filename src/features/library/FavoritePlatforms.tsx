import { useState } from 'react'
import { IconX } from '@tabler/icons-react'
import { PlatformLogo } from '../catalog/FilterChoices'
import { platforms } from './platforms'
import { platformId } from './shelfModel'
import { moveItem } from './moveItem'
import { DragHandle } from '../../ui/DragHandle'
import s from './library.module.css'

export function FavoritePlatforms({ initial }: { initial: string[] }) {
  const [picked, setPicked] = useState(() => [...new Set(initial)])
  const selected = picked.map(platformId)
  return (
    <fieldset className={s.favorites}>
      <legend>Plataformas favoritas</legend>
      <input type="hidden" name="platforms" value={picked.join(', ')} />
      <ol>
        {picked.map((name, i) => (
          <li key={name} data-order={i}>
            <DragHandle label={name} index={i} move={(to) => setPicked(moveItem(picked, i, to))} />
            <PlatformLogo name={name} /> {name}
            <button
              type="button"
              aria-label={'Quitar ' + name}
              onClick={() => setPicked(picked.filter((p) => p !== name))}
            >
              <IconX size={16} aria-hidden />
            </button>
          </li>
        ))}
      </ol>
      <select
        aria-label="Añadir plataforma favorita"
        value=""
        onChange={(e) => {
          if (e.target.value) setPicked([...picked, e.target.value])
        }}
      >
        <option value="">Añadir plataforma…</option>
        {platforms
          .filter((p) => !selected.includes(p.id))
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
      </select>
    </fieldset>
  )
}
