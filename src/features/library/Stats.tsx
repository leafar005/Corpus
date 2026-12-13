import { useState } from 'react'
import { genreStats, histogram } from './profileModel'
import type { Row } from '../catalog/model'
import { str } from '../catalog/model'
import s from './library.module.css'
export function Stats({ list, entries }: { list: Row[]; entries: Row[] }) {
  const [year, setYear] = useState('')
  const years = [
    ...new Set(list.map((r) => (str(r.last_played_at) || str(r.updated_at)).slice(0, 4)).filter(Boolean)),
  ]
    .sort()
    .reverse()
  const bins = histogram(list, entries)
  const genres = genreStats(list, year)
  const max = Math.max(1, ...genres.map(([, v]) => v.hours))
  function point(index: number, radius: number) {
    const angle = (Math.PI * 2 * index) / genres.length - Math.PI / 2
    return 100 + radius * Math.cos(angle) + ',' + (100 + radius * Math.sin(angle))
  }
  return (
    <div className={s.group}>
      <h2>Estadísticas</h2>
      <p>
        {list.length} juegos · {entries.length} registros
      </p>
      <h3>Distribución de notas</h3>
      <ul className={s.list}>
        {bins.map((n, i) => (
          <li key={i}>
            {i + 1}/10{' '}
            <meter aria-label={'Juegos con nota ' + (i + 1)} value={n} min="0" max={Math.max(1, ...bins)} /> {n}
          </li>
        ))}
      </ul>
      <h3>Horas por género</h3>
      <label>
        Año del radar{' '}
        <select value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">Todos</option>
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </label>
      {genres.length >= 3 && (
        <svg className={s.chart} role="img" aria-label="Radar de horas por género" viewBox="0 0 200 200">
          {[30, 60, 90].map((radius) => (
            <polygon
              key={radius}
              fill="none"
              stroke="var(--edge)"
              points={genres.map((_, i) => point(i, radius)).join(' ')}
            />
          ))}
          {genres.map(([name], i) => (
            <polyline key={name} points={'100,100 ' + point(i, 90)} stroke="var(--edge)">
              <title>{name}</title>
            </polyline>
          ))}
          <polygon
            fill="var(--tint)"
            stroke="currentColor"
            points={genres.map(([, g], i) => point(i, (90 * g.hours) / max)).join(' ')}
          />
        </svg>
      )}
      <ul>
        {genres.map(([label, stat]) => (
          <li key={label}>
            {label} · {stat.hours.toLocaleString('es-ES')} h · {stat.games.size} juegos
          </li>
        ))}
      </ul>
      {!genres.length && <p>No hay horas por género en este periodo.</p>}
    </div>
  )
}
