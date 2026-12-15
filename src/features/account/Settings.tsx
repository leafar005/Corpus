import { AccountPanel } from './AccountPages'
import { canViewDesign } from './display'
import { Install } from '../../platform/Install'
import { IconBell, IconChevronDown, IconChevronRight, IconChevronUp, IconDatabaseImport, IconDeviceGamepad2, IconInfoCircle, IconLayoutGrid, IconPalette } from '@tabler/icons-react'
import { Link } from 'react-router'
import {lazy,Suspense} from 'react'
import { accents, modes } from '../design/appearance'
import { defaults, normalizedOrder, sectionLabels } from '../../data/settingsModel'
import type { Changes, Settings as Values } from '../../data/settingsModel'
import { Button } from '../../ui/Primitives'
import { useAccount } from './AccountLayout'
import styles from './account.module.css'

const DebugClear=import.meta.env.DEV ? lazy(()=>import('../library/DebugClear')) : null

function Sections({ values, group, save }: { values: Values; group: 'home_sections' | 'info_tab'; save: (patch: Changes) => void }) {
  const orderKey = `${group}_order` as const
  const hiddenKey = `${group}_hidden` as const
  const order = normalizedOrder(values[orderKey], defaults[orderKey])
  const hidden = values[hiddenKey]
  function move(index: number, offset: number) {
    const next = [...order]
    next.splice(index + offset, 0, ...next.splice(index, 1))
    save({ [orderKey]: next })
  }
  return <section className={styles.preferences}><h2><IconLayoutGrid size={21} aria-hidden />{group === 'home_sections' ? 'Secciones de Inicio' : 'Secciones de Información'}</h2>
    <p>Marca las secciones visibles y elige su orden.</p>
    {order.map((key, index) => <div key={key} className={styles.row}>
      <label><input type="checkbox" checked={!hidden.includes(key)} onChange={event => {
        save({ [hiddenKey]: event.target.checked ? hidden.filter(id => id !== key) : [...hidden, key] })
      }} />{sectionLabels[key]}</label>
      <button type="button" aria-label={'Subir ' + sectionLabels[key]} disabled={index === 0} onClick={() => move(index, -1)}><IconChevronUp size={18} aria-hidden /></button>
      <button type="button" aria-label={'Bajar ' + sectionLabels[key]} disabled={index === order.length - 1} onClick={() => move(index, 1)}><IconChevronDown size={18} aria-hidden /></button>
    </div>)}
  </section>
}
const colorValue = (hex: string) => Number.parseInt('ff' + hex.slice(1), 16)
export function Settings() {
  const { user, titles, preferences: { record, syncing, issue, change, retry } } = useAccount()
  const values = record?.values
  return <><h1>Preferencias</h1>
    {issue && <div role="alert">{issue} <Button variant="outline" onClick={retry}>Reintentar</Button></div>}
    {!values && !issue && <p role="status">Cargando preferencias…</p>}
    {values && <>
      <p role="status">{user ? (syncing ? 'Sincronizando…' : Object.keys(record.pending).length ? 'Cambios pendientes de sincronización' :
        issue ? 'Mostrando los ajustes de este dispositivo' : 'Preferencias sincronizadas') : 'Guardadas en este dispositivo'}</p>
      {user && <div className={styles.links}>
        <Link to="/ajustes/integraciones"><IconDatabaseImport size={20} aria-hidden />Importar juegos<IconChevronRight size={17} aria-hidden /></Link>
        <Link to="/ajustes/notificaciones"><IconBell size={20} aria-hidden />Notificaciones<IconChevronRight size={17} aria-hidden /></Link>
      </div>}
      <section className={styles.preferences}><h2><IconPalette size={21} aria-hidden />Apariencia</h2>
        <label>Tema<select value={values.theme_mode} onChange={e => void change({ theme_mode: e.target.value as Values['theme_mode'] })}>
          {Object.entries(modes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label><span className={styles.accent}>Color de acento</span><select value={values.theme_color ?? ''} onChange={e => void change({ theme_color: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Predeterminado</option>
          {values.theme_color !== null && !Object.values(accents).some(hex => colorValue(hex) === values.theme_color) && <option value={values.theme_color}>Color personalizado</option>}
          {Object.entries(accents).map(([name, hex]) => <option key={name} value={colorValue(hex)}>{name}</option>)}</select></label>
        <label>Columnas en móvil<select value={values.mobile_grid_columns} onChange={e => void change({ mobile_grid_columns: Number(e.target.value) as 2 | 3 | 4 })}>
          {[2, 3, 4].map(n => <option key={n}>{n}</option>)}</select></label>
        <label><input type="checkbox" checked={titles.visible} onChange={e => titles.toggle(e.target.checked)} />Títulos bajo las carátulas</label>
        <label><input type="checkbox" checked={values.floating_mobile_nav} onChange={e => void change({ floating_mobile_nav: e.target.checked })} />Barra flotante en móvil</label>
      </section>
      <section className={styles.preferences}><h2><IconDeviceGamepad2 size={21} aria-hidden />Juegos y tiendas</h2>
        <label><input type="checkbox" checked={values.localize_links} onChange={e => void change({ localize_links: e.target.checked })} />Localizar enlaces de tiendas</label>
        <label>Fuente de tiempos<select value={values.time_source_pref} onChange={e => void change({ time_source_pref: e.target.value as Values['time_source_pref'] })}>
          <option value="igdb">IGDB</option><option value="duracionde">Duración de</option></select></label>
        {(['anticipated_countdown_style', 'wishlist_countdown_style'] as const).map(key =>
          <label key={key}>{key === 'anticipated_countdown_style' ? 'Cuenta atrás de anticipados' : 'Cuenta atrás de wishlist'}
            <select value={values[key]} onChange={e => void change({ [key]: e.target.value })}>
              <option value="days_only">Solo días</option><option value="full">Completa</option></select></label>)}
        <label>Días de aviso para ofertas<select value={values.home_bundles_ending_soon_days}
          onChange={e => void change({ home_bundles_ending_soon_days: Number(e.target.value) })}>
          {Array.from({ length: 30 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select></label>
      </section>
      <Sections group="home_sections" values={values} save={change} /><Sections group="info_tab" values={values} save={change} />
    </>}
    <h2>Mi cuenta</h2><AccountPanel />
    {user && DebugClear && <Suspense fallback={null}><DebugClear owner={user.id}/></Suspense>}
    <Install />
    <div className={styles.links}>{canViewDesign(user?.email) && <Link to="/design"><IconPalette size={20} aria-hidden />Sistema de diseño<IconChevronRight size={17} aria-hidden /></Link>}
      <Link to="/informacion"><IconInfoCircle size={20} aria-hidden />Acerca de Corpus<IconChevronRight size={17} aria-hidden /></Link></div>
  </>
}
