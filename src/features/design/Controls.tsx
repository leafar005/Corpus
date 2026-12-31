import { useState } from 'react'
import { IconEye, IconEyeOff, IconHeart } from '@tabler/icons-react'
import { Button, Section } from '../../ui/Primitives'
import type { ButtonVariant } from '../../ui/Primitives'
import s from '../../ui/components.module.css'

const variants: [ButtonVariant, string][] = [
  ['primary', 'Primario'], ['secondary', 'Secundario'], ['outline', 'Neutro'],
  ['ghost', 'Texto'], ['accent', 'Acento'], ['danger', 'Destructivo'],
]

export function Buttons() {
  const [last, setLast] = useState('')
  const [favorite, setFavorite] = useState(false)
  const [filter, setFilter] = useState('Todos')
  return <>
    <Section title="Variantes"><div className={s.row}>
      {variants.map(([variant, label]) => <Button key={variant} variant={variant} onClick={() => setLast(label)}>{label}</Button>)}
      <Button disabled>Deshabilitado</Button>
    </div></Section>
    <Section title="Tamaños"><div className={s.row}>
      {([['small', 'Pequeño'], ['medium', 'Mediano'], ['large', 'Grande']] as const).map(([size, label]) =>
        <Button key={size} size={size} onClick={() => setLast(label)}>{label}</Button>)}
    </div></Section>
    <Section title="Ancho completo"><Button className={s.full} onClick={() => setLast('Ancho completo')}>Ancho completo</Button></Section>
    <Section title="Filtros en píldora"><div className={s.row}>
      {['Todos', 'Jugando', 'Terminados'].map(label =>
        <Button key={label} variant="outline" aria-pressed={filter === label} onClick={() => setFilter(label)}>{label}</Button>)}
    </div></Section>
    <Section title="Botón de icono"><Button variant="outline" aria-label="Favorito" aria-pressed={favorite}
      onClick={() => setFavorite(!favorite)}><IconHeart size={20} fill={favorite ? 'currentColor' : 'none'} /></Button></Section>
    <p role="status">{last && 'Botón activado · ' + last}</p>
  </>
}

export function Inputs() {
  const [show, setShow] = useState(false)
  const [email, setEmail] = useState('')
  const [invalid, setInvalid] = useState(false)
  return <>
    <Section title="Campos de texto">
      <div className={s.fields}>
        <label>Correo electrónico<input type="email" autoComplete="email" placeholder="tu@email.com" value={email}
          aria-invalid={invalid} aria-describedby={invalid ? 'email-error' : undefined}
          onBlur={event => setInvalid(!event.target.validity.valid)}
          onChange={event => { setEmail(event.target.value); setInvalid(false) }} /></label>
        {invalid && <p id="email-error" className={s.error} role="alert">Introduce un correo válido.</p>}
        <label htmlFor="password-demo">Contraseña</label>
        <div className={s.password}><input id="password-demo" type={show ? 'text' : 'password'} autoComplete="new-password" />
          <Button variant="outline" aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            onClick={() => setShow(!show)}>{show ? <IconEyeOff size={20} /> : <IconEye size={20} />}</Button>
        </div>
        <label>Deshabilitado<input disabled placeholder="No editable" /></label>
      </div>
    </Section>
    <Section title="Área de texto"><label className={s.field}>Comentario<textarea rows={4} placeholder="Escribe tu opinión sobre el juego…" /></label></Section>
  </>
}

export function Selection() {
  const [rating, setRating] = useState('7.5')
  const [status, setStatus] = useState('Jugando')
  const [filters, setFilters] = useState<string[]>(['Metacritic'])
  const applied = [status, ...filters].join(' · ')
  return <>
    <Section title="Chips"><div>
      <fieldset><legend>Estado</legend><div className={s.row}>
        {['Jugando', 'Completado', 'Wishlist', 'Abandonado'].map(item => <label className={s.choice} key={item}>
          <input name="status" value={item} type="radio" checked={status === item} onChange={() => setStatus(item)} />{item}
        </label>)}
      </div></fieldset>
      <fieldset><legend>Filtros</legend><div className={s.row}>{['Metacritic', 'Co-op'].map(filter =>
        <label className={s.choice} key={filter}>
          <input
            type="checkbox"
            name="filter"
            value={filter}
            checked={filters.includes(filter)}
            onChange={event =>
              setFilters(current => event.target.checked ? [...current, filter] : current.filter(v => v !== filter))
            }
          />
          {filter}
        </label>)}
      </div></fieldset>
      <p role="status">{applied}</p>
    </div></Section>
    <Section title="Desplegables"><div className={s.row}>
      <label className={s.field}>Año<select>{['Todos', '2026', '2025', '2024', '2023'].map(year => <option key={year}>{year}</option>)}</select></label>
      <label className={s.field}>Orden<select>{['Por valoración', 'Por fecha', 'Por título'].map(sort => <option key={sort}>{sort}</option>)}</select></label>
    </div></Section>
    <Section title="Interruptor"><label className={s.choice}><input type="checkbox" role="switch" defaultChecked />Notificaciones push</label></Section>
    <Section title="Puntuación"><label className={s.field}>Puntuación global
      <input type="range" min="0" max="10" step=".5" value={rating} onChange={event => setRating(event.target.value)} />
      <output>{rating}</output>
    </label></Section>
  </>
}
