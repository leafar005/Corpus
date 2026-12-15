export const modes = { system: 'Sistema', light: 'Claro', dark: 'Oscuro' } as const
export const accents = {
  violeta: '#7c4dff',
  azul: '#448aff',
  turquesa: '#009688',
  verde: '#4caf50',
  ambar: '#ffc107',
  naranja: '#ff9800',
  rojo: '#ff5252',
  rosa: '#ff4081',
} as const
export type Mode = keyof typeof modes
export type Accent = keyof typeof accents
export type Columns = 2 | 3 | 4
export interface Appearance {
  mode: Mode
  accent: Accent
  columns: Columns
}
const initial: Appearance = { mode: 'system', accent: 'violeta', columns: 3 }

export function parseAppearance(raw: string | null): Appearance {
  try {
    const data: unknown = JSON.parse(raw ?? 'null')
    if (typeof data !== 'object' || data === null) return initial
    const { mode, accent, columns } = data as Partial<Record<keyof Appearance, unknown>>
    return {
      mode: typeof mode === 'string' && Object.hasOwn(modes, mode) ? (mode as Mode) : initial.mode,
      accent: typeof accent === 'string' && Object.hasOwn(accents, accent) ? (accent as Accent) : initial.accent,
      columns: columns === 2 || columns === 4 ? columns : 3,
    }
  } catch {
    return initial
  }
}

// Keep white labels readable even when the chosen accent is amber or a custom pastel.
export function actionColor(hex: string) {
  const values = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
  const weights = [0.2126, 0.7152, 0.0722]
  for (let percent = 90; percent > 0; percent -= 5) {
    const channels = values.map((value) => Math.round((value * percent) / 100))
    const luminance = channels.reduce((sum, channel, index) => {
      const c = channel / 255
      return sum + weights[index]! * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    }, 0)
    if (1.05 / (luminance + 0.05) >= 4.5) return 'rgb(' + channels.join(' ') + ')'
  }
  return '#643ad5'
}
