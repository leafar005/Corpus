import { platforms as systems } from '../library/platforms'
import type { ReactNode, CSSProperties } from 'react'
import { IconDeviceGamepad2 } from '@tabler/icons-react'
import s from './filters.module.css'

const assets = import.meta.glob<string>(
  '../../../assets/images/{windows,mac,linux,steam,playstation,xbox,switch,switch2,wii,wiiu,3ds,ds,android,vr}.png',
  { eager: true, import: 'default', query: '?url' },
)
function brand(name: string): [string, string] {
  if (/playstation|^ps[1-5pv]/i.test(name)) return ['PlayStation', 'playstation']
  if (/xbox/i.test(name)) return ['Xbox', 'xbox']
  if (/switch|nintendo|game ?boy|wii|^3?ds/i.test(name))
    return [
      'Nintendo',
      /switch 2/i.test(name)
        ? 'switch2'
        : /wii u/i.test(name)
          ? 'wiiu'
          : /wii/i.test(name)
            ? 'wii'
            : /3ds/i.test(name)
              ? '3ds'
              : /\bds/i.test(name)
                ? 'ds'
                : /switch/i.test(name)
                  ? 'switch'
                  : '',
    ]
  if (/steam|windows|linux|mac|^pc\b/i.test(name))
    return [
      'Ordenador',
      /mac/i.test(name) ? 'mac' : /linux/i.test(name) ? 'linux' : /steam/i.test(name) ? 'steam' : 'windows',
    ]
  if (/ios|android/i.test(name)) return ['Móvil', /android/i.test(name) ? 'android' : '']
  return ['Otras plataformas', /vr/i.test(name) ? 'vr' : '']
}
export function platformStyle(name: string) {
  const key = name.toLowerCase()
  const platform =
    systems.find((p) => [p.id, p.label, p.short].some((n) => n.toLowerCase() === key)) ??
    systems.find((p) => p.family === brand(name)[0] || (p.id === 'PC' && /windows|^pc\b/i.test(name)))
  return { '--platform': platform?.color ?? 'var(--seed)' } as CSSProperties
}
export function PlatformLogo({ name }: { name: string }) {
  const [, file] = brand(name)
  const src = file && assets['../../../assets/images/' + file + '.png']
  return src ? (
    <img className={s.logo} loading="lazy" src={src} width="20" height="20" alt="" />
  ) : (
    <IconDeviceGamepad2 size={18} aria-hidden />
  )
}
export function Choices({
  platforms,
  title,
  items,
  input,
  clear,
}: {
  platforms: boolean
  title: string
  items: readonly string[]
  input: (name: string) => ReactNode
  clear: (fieldset: HTMLFieldSetElement) => void
}) {
  const groups = new Map<string, string[]>()
  for (const name of items) {
    const group = platforms ? brand(name)[0] : ''
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group)!.push(name)
  }
  return (
    <fieldset className={s.section} aria-label={title}>
      <legend>{title}
        <button type="button" className={s.clear} aria-label={'Borrar filtro de ' + title}
          onClick={(event) => clear(event.currentTarget.closest('fieldset')!)}>Borrar</button>
      </legend>
      {[...groups].map(([group, names]) => (
        <div className={s.line} key={group}>
          {group && <strong>{group}</strong>}
          <div className={s.choices}>
            {names.map((name) => (
              <label
                key={name}
                data-platform={platforms || undefined}
                style={platforms ? platformStyle(name) : undefined}
              >
                {input(name)}
                {platforms && <PlatformLogo name={name} />}
                {name}
              </label>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  )
}
