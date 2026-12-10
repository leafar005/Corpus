export const modes = { system: 'Sistema', light: 'Claro', dark: 'Oscuro' } as const
export const accents = {
  violeta: '#7c4dff', azul: '#448aff', turquesa: '#009688', verde: '#4caf50',
  ambar: '#ffc107', naranja: '#ff9800', rojo: '#ff5252', rosa: '#ff4081',
} as const
export type Mode = keyof typeof modes
export type Accent = keyof typeof accents
export type Columns = 2 | 3 | 4
export interface Appearance { mode: Mode; accent: Accent; columns: Columns }
const initial: Appearance = { mode: 'system', accent: 'violeta', columns: 3 }

export function parseAppearance(raw: string | null): Appearance {
  try {
    const data: unknown = JSON.parse(raw ?? 'null')
    if (typeof data !== 'object' || data === null) return initial
    const { mode, accent, columns } = data as Partial<Record<keyof Appearance, unknown>>
    return {
      mode: typeof mode === 'string' && Object.hasOwn(modes, mode) ? mode as Mode : initial.mode,
      accent: typeof accent === 'string' && Object.hasOwn(accents, accent) ? accent as Accent : initial.accent,
      columns: columns === 2 || columns === 4 ? columns : 3,
    }
  } catch { return initial }
}
