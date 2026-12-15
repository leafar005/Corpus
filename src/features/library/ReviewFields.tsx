import { useEffect, useRef } from 'react'
import {
  IconDeviceGamepad2,
  IconPlayerPause,
  IconChecks,
  IconTrophy,
  IconX,
  IconBookmark,
  IconHeart,
  IconPhotoPlus,
  IconStarFilled,
  IconMusic,
  IconPhoto,
  IconBook,
} from '@tabler/icons-react'
import { number, statusLabels, type Row } from '../catalog/model'
import { effectiveRating, statuses, subratings, type Status } from './reviewModel'
import r from './review.module.css'

const icons = {
  playing: IconDeviceGamepad2,
  beaten: IconChecks,
  completed: IconTrophy,
  abandoned: IconX,
  wishlist: IconHeart,
  on_hold: IconPlayerPause,
  to_play: IconBookmark,
}
export function StartReview({ choose }: { choose: (s: Status) => void }) {
  return (
    <div className={r.quick}>
      {statuses.map((status) => {
        const Icon = icons[status]
        return (
          <button type="button" key={status} onClick={() => choose(status)}>
            <Icon aria-hidden size={20} />
            {statusLabels[status]}
          </button>
        )
      })}
    </div>
  )
}

export function StatePicker({ current, choose }: { current: Status; choose: (s: Status) => void }) {
  return (
    <fieldset className={r.states}>
      <legend>Estado</legend>
      {statuses.map((status) => {
        const Icon = icons[status]
        return (
          <label key={status}>
            <input
              type="radio"
              name="status"
              value={status}
              checked={current === status}
              onChange={() => choose(status)}
            />
            <Icon size={19} aria-hidden />
            {statusLabels[status]}
          </label>
        )
      })}
    </fieldset>
  )
}

const scoreIcons = [IconStarFilled, IconDeviceGamepad2, IconBook, IconMusic, IconPhoto]
export function Ratings({ scores, change }: { scores: Row; change: (v: Row) => void }) {
  const partial = Object.keys(subratings).some((k) => (number(scores[k]) ?? 0) >= 1)
  const average = effectiveRating(scores)
  return (
    <section className={r.ratings}>
      <div className={r.heading}>
        <strong>Puntuación</strong>
        <output>
          <IconStarFilled size={17} aria-hidden />{' '}
          {average?.toLocaleString('es-ES', { maximumFractionDigits: 2 }) ?? 'Sin nota'}
          {average != null && ' / 10'}
        </output>
      </div>
      {Object.entries({ rating: 'Nota global', ...subratings }).map(([key, label], i) => {
        const Icon = scoreIcons[i]!
        const computed = i === 0 && partial
        const value = computed ? Number(average?.toFixed(2)) : scores[key]
        const update = (v: string) => change({ ...scores, [key]: v })
        return (
          <div key={key} className={r.score}>
            <label htmlFor={'value-' + key}>
              <Icon size={18} aria-hidden />
              {label}
            </label>
            <input
              aria-label={'Ajustar ' + label.toLowerCase()}
              type="range"
              min="0"
              max="10"
              step=".1"
              disabled={computed}
              value={number(value) ?? 0}
              aria-valuetext={value ? String(value) + ' de 10' : 'Sin nota'}
              onChange={(e) => {
                const next = e.target.valueAsNumber
                if (next >= 1) update(e.target.value)
                else update(next > 0 && !number(value) ? '1' : '')
              }}
            />
            <input
              type="number"
              step="any"
              min="1"
              max="10"
              name={key}
              id={'value-' + key}
              readOnly={computed}
              value={value == null ? '' : String(value)}
              placeholder="—"
              onChange={(e) => update(e.target.value)}
            />
          </div>
        )
      })}
      <small>Al puntuar por apartados, la nota global se calcula con su media.</small>
    </section>
  )
}

function Preview({ image, index, remove }: { image: File | string; index: number; remove: () => void }) {
  const ref = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (typeof image === 'string') return
    const url = URL.createObjectURL(image)
    if (ref.current) ref.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [image])
  return (
    <div>
      <img ref={ref} src={typeof image === 'string' ? image : undefined} alt={'Foto ' + index} />
      <button type="button" onClick={remove} aria-label={'Quitar foto ' + index}>
        <IconX size={18} aria-hidden />
      </button>
    </div>
  )
}
export function Photos({
  files,
  images,
  setFiles,
  setImages,
}: {
  files: File[]
  images: string[]
  setFiles: (next: File[]) => void
  setImages: (next: string[]) => void
}) {
  return (
    <div className={r.photos}>
      {images.map((url, i) => (
        <Preview
          key={url}
          image={url}
          index={i + 1}
          remove={() => setImages(images.filter((_, idx) => idx !== i))}
        />
      ))}
      {files.map((file, i) => (
        <Preview
          key={i}
          image={file}
          index={images.length + i + 1}
          remove={() => setFiles(files.filter((_, idx) => idx !== i))}
        />
      ))}
      <label>
        <IconPhotoPlus size={22} aria-hidden /> Añadir fotos
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            setFiles([...files, ...Array.from(e.target.files ?? [])])
            e.target.value = ''
          }}
        />
      </label>
    </div>
  )
}
