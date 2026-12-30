import { IconCheck } from '@tabler/icons-react'
import { Section } from '../../ui/Primitives'
import { useAppearance } from './Guide'
import { accents } from './appearance'
import type { Accent, Columns } from './appearance'
import styles from '../../ui/components.module.css'

const palette = [
  ['Primario', '--seed'], ['Secundario', '--secondary'], ['Superficie', '--surface'],
  ['Fondo', '--bg'], ['Control', '--control'], ['Error', '--error'], ['Contenedor primario', '--tint'],
] as const

export function Foundations() {
  const { appearance, change } = useAppearance()
  return <>
    <Section title="Paleta">
      <div className={styles.palette}>{palette.map(([label, variable]) => <div key={label}>
        <div className={styles.swatch} style={{ backgroundColor: 'var(' + variable + ')' }} />
        <span>{label}</span>
      </div>)}</div>
      <fieldset><legend>Color de acento</legend><div className={styles.row}>
        {(Object.entries(accents) as [Accent, string][]).map(([name, value]) => <label key={name} className={styles.colorChoice}>
          <input type="radio" name="accent" value={name} aria-label={name} checked={appearance.accent === name}
            onChange={() => change({ accent: name })} />
          <span style={{ backgroundColor: value }}>{appearance.accent === name && <IconCheck size={18} aria-hidden="true" />}</span>
        </label>)}
      </div></fieldset>
    </Section>
    <Section title="Tipografía">
      <div className={styles.specimen}>
        <span>Syne · Títulos</span><p className={styles.hero}>Bienvenido,<br /><strong>jugador</strong></p>
        <div className={styles.typeScale}><span>Cuerpo · Sistema</span><small>Etiqueta</small><span>0123456789</span></div>
      </div>
    </Section>
    <Section title="Radios y formas"><div className={styles.shapes}>
      {[8, 12, 16].map(radius => <div key={radius} style={{ borderRadius: radius }}>{radius} px</div>)}
      <div style={{ borderRadius: 'var(--pill-radius)' }}>Píldora</div>
    </div></Section>
    <Section title="Cuadrícula">
      <fieldset><legend>Columnas en móvil</legend><div className={styles.row}>
        {([2, 3, 4] as Columns[]).map(columns => <label className={styles.choice} key={columns}>
          <input type="radio" name="columns" checked={appearance.columns === columns} onChange={() => change({ columns })} />{columns}
        </label>)}
      </div></fieldset>
      <div className={styles.gridSample} aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <span key={i} />)}</div>
    </Section>
  </>
}
