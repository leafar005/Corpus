import { platforms as systems } from '../library/platforms'
import { platformId } from '../library/shelfModel'
import { useState, type ReactNode, type CSSProperties } from 'react'
import { IconChevronDown, IconDeviceDesktop, IconDeviceGamepad2 } from '@tabler/icons-react'
import s from './filters.module.css'

const assets = import.meta.glob<string>(
  '../../../assets/images/{windows,mac,linux,steam,playstation,xbox,switch,switch2,wii,wiiu,3ds,ds,android,vr}.png',
  { eager: true, import: 'default', query: '?url' },
)
function brand(name: string): [string, string] {
  if (/vr|oculus|vive|quest|cardboard/i.test(name)) return ['Realidad virtual', 'vr']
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
  if (/steam|windows|linux|mac|macos|^pc\b/i.test(name))
    return [
      'Ordenador',
      /mac/i.test(name) ? 'mac' : /linux/i.test(name) ? 'linux' : /steam/i.test(name) ? 'steam' : 'windows',
    ]
  if (/ios|iphone|ipad|android/i.test(name)) return ['Móvil', /android/i.test(name) ? 'android' : 'mac']
  if (/sega|dreamcast|saturn|mega ?drive|genesis|master system|game gear/i.test(name)) return ['SEGA', '']
  return ['Otras plataformas', '']
}
const darkPlatformText = new Set(['Wii', 'Nintendo DS', 'Game Boy', 'Android', 'VR', 'Dreamcast', 'Battle.net'])
const chipColorOverrides: Record<string, string> = {
  'Wii U': '#007da3',
  Linux: '#cc4700',
  'EA App': '#d92626',
}

export function platformStyle(name: string) {
  const trimmed = name.trim()
  if (/google|stadia/i.test(trimmed)) {
    return { '--platform': '#d84315', '--platform-text': '#fff' } as CSSProperties
  }
  if (/fire ?tv|amazon|luna/i.test(trimmed)) {
    return { '--platform': '#ff9800', '--platform-text': '#212121' } as CSSProperties
  }
  const id = platformId(trimmed)
  const platform =
    (id ? systems.find((p) => p.id === id) : undefined) ??
    (/playstation|^ps[1-5pv]/i.test(trimmed)
      ? systems.find((p) => p.id === 'PS4')
      : /xbox/i.test(trimmed)
        ? systems.find((p) => p.id === 'Xbox')
        : /sega|saturn|game gear/i.test(trimmed)
          ? systems.find((p) => p.id === 'Mega Drive')
          : /nintendo|famicom/i.test(trimmed)
            ? systems.find((p) => p.id === 'Nintendo Switch')
            : undefined)
  const color = (platform && chipColorOverrides[platform.id]) ?? platform?.color ?? '#455a64'
  return {
    '--platform': color,
    '--platform-text': platform && darkPlatformText.has(platform.id) ? '#212121' : '#fff',
  } as CSSProperties
}
const neutralMosaicKeys = new Set([
  'pc',
  'windows',
  'pc (microsoft windows)',
  'mac',
  'apple',
  'ios',
  'iphone',
  'wii',
  'ds',
  'nintendo ds',
  'game boy',
  'vr',
  'realidad virtual',
  'steam',
  'epic',
  'epic games',
  'epic games store',
])
const mosaicAliases: Record<string, { label: string; short: string }> = {
  pc: { label: 'PC', short: 'PC' },
  playstation: { label: 'PlayStation', short: 'PS' },
  xbox: { label: 'Xbox', short: 'Xbox' },
  switch: { label: 'Nintendo Switch', short: 'Switch' },
  switch2: { label: 'Nintendo Switch 2', short: 'Switch 2' },
  wii: { label: 'Nintendo Wii', short: 'Wii' },
  wiiu: { label: 'Nintendo Wii U', short: 'Wii U' },
  '3ds': { label: 'Nintendo 3DS', short: '3DS' },
  ds: { label: 'Nintendo DS', short: 'DS' },
  mac: { label: 'Mac', short: 'Mac' },
  android: { label: 'Android', short: 'Android' },
  ios: { label: 'iOS', short: 'iOS' },
  vr: { label: 'Realidad virtual', short: 'VR' },
}
function mosaicColor(name: string, exactColor?: string) {
  const key = name.trim().toLowerCase()
  if (/3ds/i.test(key)) return '#d9232a'
  if (/wii ?u/i.test(key)) return '#009ac7'
  if (/gamecube|game ?boy advance|\bgba\b/i.test(key)) return '#7c6ae6'
  if (/playstation|^ps[1-5pv]/i.test(key)) return '#1b74e4'
  if (/xbox/i.test(key)) return '#1db91d'
  if (/switch|nes|n64|nintendo/i.test(key)) return '#ee1c25'
  if (/android/i.test(key)) return '#3ddc84'
  if (/linux/i.test(key)) return '#f06215'
  if (/gog/i.test(key)) return '#a84aad'
  if (/dreamcast/i.test(key)) return '#ff6d00'
  if (/mega ?drive|genesis/i.test(key)) return '#1976d2'
  if (/master system/i.test(key)) return '#d32f2f'
  return exactColor ?? 'var(--seed)'
}
export function platformMosaicMeta(name: string) {
  const trimmed = name.trim()
  const key = trimmed.toLowerCase()
  const exact = systems.find((p) => [p.id, p.label, p.short].some((n) => n.toLowerCase() === key))
  const alias = mosaicAliases[key]
  const label = alias?.label ?? (exact?.id === 'PC' ? 'PC' : exact?.label.replace(/\s*\(.*\)$/, '') ?? trimmed)
  const short = alias?.short ?? exact?.short ?? trimmed
  const neutral = neutralMosaicKeys.has(key) || (exact ? neutralMosaicKeys.has(exact.id.toLowerCase()) : false)
  const color = neutral ? '#9e9ea7' : mosaicColor(trimmed, exact?.color)
  return {
    label,
    short,
    neutral,
    style: { '--tile-color': color } as CSSProperties,
  }
}
export function PlatformMosaicIcon({ name, size = 24 }: { name: string; size?: number }) {
  if (/^(pc|windows|pc \(microsoft windows\))$/i.test(name.trim())) {
    return <IconDeviceDesktop className={s.mosaicIcon} size={size} stroke={1.9} aria-hidden />
  }
  const [, file] = brand(name)
  const src = file && assets['../../../assets/images/' + file + '.png']
  return src ? (
    <span
      className={s.mosaicLogo}
      aria-hidden
      style={{ '--logo-url': `url("${src}")`, width: size, height: size } as CSSProperties}
    />
  ) : (
    <IconDeviceGamepad2 className={s.mosaicIcon} size={size} aria-hidden />
  )
}
export function PlatformLogo({ name }: { name: string }) {
  const [, file] = brand(name)
  const src = file && assets['../../../assets/images/' + file + '.png']
  return src ? (
    <span
      className={s.logo}
      aria-hidden
      style={{ '--logo-url': `url("${src}")` } as CSSProperties}
    />
  ) : (
    <IconDeviceGamepad2 className={s.generic} size={18} aria-hidden />
  )
}
export function Choices({
  platforms,
  title,
  count = 0,
  items,
  input,
  clear,
}: {
  platforms: boolean
  title: string
  count?: number
  items: readonly string[]
  input: (name: string) => ReactNode
  clear: (fieldset: HTMLFieldSetElement) => void
}) {
  const [open, setOpen] = useState(false)
  const groups = new Map<string, string[]>()
  for (const name of items) {
    const group = platforms ? brand(name)[0] : ''
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group)!.push(name)
  }
  return (
    <fieldset className={s.section} aria-label={title} data-open={open || undefined}>
      <legend className="srOnly">{title}</legend>
      <div className={s.header}>
        <button
          type="button"
          className={s.trigger}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span className={s.title}>{title}</span>
          {count > 0 && <span className={s.count}>{count}</span>}
          <IconChevronDown size={18} aria-hidden className={s.chevron} />
        </button>
        {count > 0 && (
          <button
            type="button"
            className={s.clear}
            aria-label={'Borrar filtro de ' + title}
            onClick={(event) => {
              const fieldset = event.currentTarget.closest('fieldset')!
              clear(fieldset)
              fieldset.dispatchEvent(new Event('change', { bubbles: true }))
            }}
          >
            Borrar
          </button>
        )}
      </div>
      <div className={s.dropdown} data-open={open || undefined} inert={!open || undefined}>
        <div className={s.dropdownInner}>
          <div className={s.dropdownContent}>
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
          </div>
        </div>
      </div>
    </fieldset>
  )
}
