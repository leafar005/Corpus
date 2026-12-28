import { describe, expect, it } from 'vitest'
import { bundleDestination, corpusTabs, preferredTab, tabForPath } from '../../src/app/navigation'
import { actionColor, parseAppearance } from '../../src/features/design/appearance'

describe('rutas públicas de Corpus', () => {
  it('restaura la pestaña anterior al actualizar y da prioridad a la preferencia actual', () => {
    const saved = (legacy: string, last: string | null = null) =>
      preferredTab({ getItem: key => key === 'flutter.main_tab_index' ? legacy : last })
    expect(saved('3')).toBe('/mis-juegos')
    expect(saved('0')).toBe('/inicio')
    expect(saved('1', '/perfil')).toBe('/perfil')
    expect(saved('2', '/no-existe')).toBe('/inicio')
    expect(saved('-1')).toBe('/inicio')
    expect(saved('25')).toBe('/inicio')
  })
  it.each(corpusTabs)('reconoce la raíz y los detalles de $label', tab => {
    expect(tabForPath(tab.path)).toBe(tab.path)
    expect(tabForPath(tab.path + '/resena/abc')).toBe(tab.path)
  })
  it('mantiene límites de segmento y alias históricos', () => {
    expect(tabForPath('/')).toBe('/inicio')
    expect(tabForPath('/perfil-ajeno')).toBeUndefined()
    expect(tabForPath('/bundles/abc')).toBe('/buscar')
    expect(bundleDestination('/bundles/')).toBe('/buscar')
    expect(bundleDestination('/bundles/abc/')).toBe('/buscar/bundle/abc')
  })
})
describe('preferencias de la guía', () => {
  it.each([null, 'false', '{', '{"mode":"toString","accent":"__proto__","columns":5}'])('recupera defaults ante %s', raw => {
    expect(parseAppearance(raw)).toEqual({ mode: 'system', accent: 'violeta', columns: 3 })
  })
  it('conserva los campos válidos aunque otro campo sea antiguo', () => {
    expect(parseAppearance('{"mode":"dark","accent":"rosa","columns":"6"}')).toEqual({ mode: 'dark', accent: 'rosa', columns: 3 })
  })
})

it('ajusta el fondo de las acciones con acentos claros y conserva el matiz violeta', () => {
  expect(actionColor('#ffffff')).toBe('rgb(115 115 115)')
  expect(actionColor('#000000')).toBe('rgb(0 0 0)')
  expect(actionColor('#7c4dff')).toBe('rgb(112 69 230)')
})
