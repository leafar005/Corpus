import { useState } from 'react'
import { Link } from 'react-router'
import { IconArrowUpRight, IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import { Button, Section } from '../../ui/Primitives'
import image1 from '../../../assets/guest_showcase/eldenring01.jpg'
import image2 from '../../../assets/guest_showcase/eldenring02.jpg'
import image3 from '../../../assets/guest_showcase/eldenring03.jpg'
import s from '../../ui/components.module.css'

const captures = [image1, image2, image3] as const
export function Surfaces() {
  const [index, setIndex] = useState(0)
  return <>
    <Section title="Tarjeta y galería"><figure className={s.gallery}>
      <img src={captures[index]} width="640" height="360" alt={'Captura ' + (index + 1) + ' de Elden Ring'} loading="lazy" />
      <figcaption><div><strong>Elden Ring</strong><small aria-live="polite">Captura {index + 1} de {captures.length}</small></div>
        <div className={s.row}>
          <Button aria-label="Captura anterior" variant="outline" onClick={() => setIndex((index + 2) % captures.length)}><IconChevronLeft /></Button>
          <Button aria-label="Captura siguiente" variant="outline" onClick={() => setIndex((index + 1) % captures.length)}><IconChevronRight /></Button>
        </div>
      </figcaption>
    </figure></Section>
    <Section title="Filas de ajustes">
      <Link className={s.listRow} to="/design/fundamentos">Apariencia <IconArrowUpRight size={18} /></Link>
      <Link className={s.listRow} to="/design/feedback">Avisos <IconArrowUpRight size={18} /></Link>
    </Section>
    <Section title="Insignias"><div className={s.row}>{['92', '68', '42', 'Jugando', 'Nuevo'].map((value, i) =>
      <span className={s.badge} data-score={['high', 'medium', 'low'][i]} key={value}>{value}</span>)}</div></Section>
    <Section title="Avatar y progreso"><div className={s.row}>
      <span className={s.avatar} aria-label="Avatar de Corpus" role="img">C</span>
      <label className={s.field}>Nivel · 75 %<progress value={75} max={100}>75 %</progress></label>
    </div></Section>
  </>
}
