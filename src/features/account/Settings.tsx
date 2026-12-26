import { Skeleton } from '../../ui/Skeleton'
import { DragHandle } from '../../ui/DragHandle'
import { Capacitor } from '@capacitor/core'
import { AccountPanel } from './AccountPages'
import { canViewDesign } from './display'
import { Install } from '../../platform/Install'
import {
  IconHome,
  IconUserCircle,
  IconDeviceMobile,
  IconBell,
  IconChevronDown,
  IconChevronRight,
  IconChevronUp,
  IconDatabaseImport,
  IconDeviceGamepad2,
  IconInfoCircle,
  IconLayoutGrid,
  IconPalette,
} from '@tabler/icons-react'
import { Link, useSearchParams } from 'react-router'
import { lazy, Suspense } from 'react'
import { accents, modes } from '../design/appearance'
import { defaults, normalizedOrder, sectionLabels } from '../../data/settingsModel'
import type { Changes, Settings as Values } from '../../data/settingsModel'
import { Button } from '../../ui/Primitives'
import { useAccount } from './AccountLayout'
import styles from './account.module.css'

const DebugClear = import.meta.env.DEV ? lazy(() => import('../library/DebugClear')) : null

function Sections({
  values,
  group,
  save,
}: {
  values: Values
  group: 'home_sections' | 'info_tab'
  save: (patch: Changes) => void
}) {
  const orderKey = `${group}_order` as const
  const hiddenKey = `${group}_hidden` as const
  const order = normalizedOrder(values[orderKey], defaults[orderKey])
  const hidden = values[hiddenKey]
  function move(index: number, offset: number) {
    if (!offset || index + offset < 0 || index + offset >= order.length) return
    const next = [...order]
    next.splice(index + offset, 0, ...next.splice(index, 1))
    save({ [orderKey]: next })
  }
  return (
    <section className={styles.preferences}>
      <h2>
        <IconLayoutGrid size={21} aria-hidden />
        {group === 'home_sections' ? 'Secciones de Inicio' : 'Secciones de Información'}
      </h2>
      <p>Marca las secciones visibles y elige su orden.</p>
      <button type="button" className={styles.restore}
        disabled={!hidden.length && order.every((key, index) => key === defaults[orderKey][index])}
        onClick={() => save({ [orderKey]: [...defaults[orderKey]], [hiddenKey]: [] })}>
        Restablecer por defecto
      </button>
      <ol className={styles.sectionOrder}>
      {order.map((key, index) => (
        <li key={key} className={styles.row} data-order={index}>
          <DragHandle label={sectionLabels[key] ?? key} index={index} move={(to) => move(index, to - index)} />
          <label>
            <input
              type="checkbox"
              checked={!hidden.includes(key)}
              onChange={(event) => {
                save({ [hiddenKey]: event.target.checked ? hidden.filter((id) => id !== key) : [...hidden, key] })
              }}
            />
            {sectionLabels[key]}
          </label>
          <button
            type="button"
            aria-label={'Subir ' + sectionLabels[key]}
            disabled={index === 0}
            onClick={() => move(index, -1)}
          >
            <IconChevronUp size={18} aria-hidden />
          </button>
          <button
            type="button"
            aria-label={'Bajar ' + sectionLabels[key]}
            disabled={index === order.length - 1}
            onClick={() => move(index, 1)}
          >
            <IconChevronDown size={18} aria-hidden />
          </button>
        </li>
      ))}
      </ol>
    </section>
  )
}
const colorValue = (hex: string) => Number.parseInt('ff' + hex.slice(1), 16)
const categories = [
  ['cuenta', 'Mi cuenta', 'Sesión, correo y contraseña', IconUserCircle],
  ['apariencia', 'Apariencia', 'Tema, color, carátulas y navegación', IconPalette],
  ['inicio', 'Pantalla de inicio', 'Contenido y orden de las secciones', IconHome],
  ['ficha', 'Ficha de juego', 'Información visible y orden de los bloques', IconLayoutGrid],
  ['juegos', 'Juegos y tiendas', 'Duración, enlaces y cuentas atrás', IconDeviceGamepad2],
  ['instalar', 'Instalar Corpus', 'Acceso desde este dispositivo', IconDeviceMobile],
] as const
export function Settings() {
  const [params] = useSearchParams()
  const category = categories.find(([key]) => key === params.get('seccion'))
  const current = category?.[0]
  const {
    user,
    titles,
    disableTransitions,
    black,
    preferences: { record, syncing, issue, change, retry },
  } = useAccount()
  const values = record?.values
  return (
    <>
      <h1>{current === 'instalar' ? 'Instalación' : (category?.[1] ?? 'Preferencias')}</h1>
      {issue && (
        <div role="alert">
          {issue}{' '}
          <Button variant="outline" onClick={retry}>
            Reintentar
          </Button>
        </div>
      )}
      {!values && !issue && <Skeleton label="Cargando preferencias…" />}
      {values && (
        <p role="status">
          {syncing
            ? 'Sincronizando…'
            : Object.keys(record.pending).length
              ? 'Cambios pendientes de sincronización'
              : issue
                ? 'Mostrando los ajustes de este dispositivo'
                : 'Preferencias sincronizadas'}
        </p>
      )}
      {!current && (
        <>
          <nav className={styles.links} aria-label="Categorías de ajustes">
            {categories
              .filter(([id]) => id !== 'instalar' || !Capacitor.isNativePlatform())
              .map(([id, label, hint, Icon]) => (
                <Link to={'?seccion=' + id} key={id} aria-label={label}>
                  <Icon size={22} aria-hidden />
                  <span>
                    {label}
                    <small>{hint}</small>
                  </span>
                  <IconChevronRight size={17} aria-hidden />
                </Link>
              ))}
          </nav>
          <div className={styles.links}>
            <Link to="/ajustes/integraciones">
              <IconDatabaseImport size={20} aria-hidden />
              Importar juegos
              <IconChevronRight size={17} aria-hidden />
            </Link>
            <Link to="/ajustes/notificaciones">
              <IconBell size={20} aria-hidden />
              Notificaciones
              <IconChevronRight size={17} aria-hidden />
            </Link>
          </div>
          <div className={styles.links}>
            {canViewDesign(user.email) && (
              <Link to="/design">
                <IconPalette size={20} aria-hidden />
                Sistema de diseño
                <IconChevronRight size={17} aria-hidden />
              </Link>
            )}
            <Link to="/informacion">
              <IconInfoCircle size={20} aria-hidden />
              Acerca de Corpus
              <IconChevronRight size={17} aria-hidden />
            </Link>
          </div>
        </>
      )}
      {values && (
        <>
          {current === 'apariencia' && (
            <section aria-label="Apariencia" className={styles.preferences}>
              <label>
                Tema
                <select
                  value={black.visible && values.theme_mode === 'dark' ? 'black' : values.theme_mode}
                  onChange={(e) => {
                    const value = e.target.value
                    black.toggle(value === 'black')
                    void change({ theme_mode: value === 'black' ? 'dark' : value as Values['theme_mode'] })
                  }}
                >
                  {Object.entries(modes).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                  <option value="black">Negro puro</option>
                </select>
              </label>
              {black.visible && values.theme_mode === 'dark' && (
                <p>Negro puro se guarda en este dispositivo. Los demás dispositivos reciben el tema oscuro.</p>
              )}
              <label>
                <span className={styles.accent}>Color de acento</span>
                <select
                  value={values.theme_color ?? ''}
                  onChange={(e) => void change({ theme_color: e.target.value ? Number(e.target.value) : null })}
                >
                  <option value="">Predeterminado</option>
                  {values.theme_color !== null &&
                    !Object.values(accents).some((hex) => colorValue(hex) === values.theme_color) && (
                      <option value={values.theme_color}>Color personalizado</option>
                    )}
                  {Object.entries(accents).map(([name, hex]) => (
                    <option key={name} value={colorValue(hex)}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Columnas en móvil
                <select
                  value={values.mobile_grid_columns}
                  onChange={(e) => void change({ mobile_grid_columns: Number(e.target.value) as 2 | 3 | 4 })}
                >
                  {[2, 3, 4].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={titles.visible}
                  onChange={(e) => titles.toggle(e.target.checked)}
                />
                Títulos bajo las carátulas
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={values.floating_mobile_nav}
                  onChange={(e) => void change({ floating_mobile_nav: e.target.checked })}
                />
                Barra flotante en móvil
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={disableTransitions.visible}
                  onChange={(e) => disableTransitions.toggle(e.target.checked)}
                  aria-describedby="motion-hint"
                />
                Desactivar transiciones
              </label>
              <p id="motion-hint">Se aplica en este dispositivo. Corpus también respeta la opción de reducir movimiento del sistema.</p>
            </section>
          )}
          {current === 'juegos' && (
            <section aria-label="Juegos y tiendas" className={styles.preferences}>
              <label>
                <input
                  type="checkbox"
                  checked={values.localize_links}
                  onChange={(e) => void change({ localize_links: e.target.checked })}
                />
                Localizar enlaces de tiendas
              </label>
              <label>
                Fuente de tiempos
                <select
                  value={values.time_source_pref}
                  onChange={(e) => void change({ time_source_pref: e.target.value as Values['time_source_pref'] })}
                >
                  <option value="igdb">IGDB</option>
                  <option value="duracionde">Duración de</option>
                </select>
              </label>
              {(['anticipated_countdown_style', 'wishlist_countdown_style'] as const).map((key) => (
                <label key={key}>
                  {key === 'anticipated_countdown_style'
                    ? 'Cuenta atrás de anticipados'
                    : 'Cuenta atrás de wishlist'}
                  <select value={values[key]} onChange={(e) => void change({ [key]: e.target.value })}>
                    <option value="days_only">Solo días</option>
                    <option value="full">Completa</option>
                  </select>
                </label>
              ))}
              <label>
                Días de aviso para ofertas
                <select
                  value={values.home_bundles_ending_soon_days}
                  onChange={(e) => void change({ home_bundles_ending_soon_days: Number(e.target.value) })}
                >
                  {[
                    ...[1, 2, 3, 4, 5],
                    ...(values.home_bundles_ending_soon_days > 5 ? [values.home_bundles_ending_soon_days] : []),
                  ].map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
            </section>
          )}
          {current === 'inicio' && <Sections group="home_sections" values={values} save={change} />}
          {current === 'ficha' && <Sections group="info_tab" values={values} save={change} />}
        </>
      )}
      {current === 'cuenta' && (
        <>
          <AccountPanel />
          {DebugClear && (
            <Suspense fallback={null}>
              <DebugClear owner={user.id} />
            </Suspense>
          )}
        </>
      )}
      {current === 'instalar' && <Install />}
    </>
  )
}
