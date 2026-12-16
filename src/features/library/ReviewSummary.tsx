import {
  IconClockHour4,
  IconStarFilled,
  IconCheck,
  IconRepeat,
  IconCalendarEvent,
  IconDeviceGamepad2,
  IconChartPie,
} from '@tabler/icons-react'
import { number, str, type Row } from '../catalog/model'
import { printedDate } from '../catalog/CatalogUI'
import { subratings, effectiveRating, completionTypes } from './reviewModel'
import s from './summary.module.css'

export function ReviewSummary({ review, detail = true }: { review: Row; detail?: boolean }) {
  const rating = effectiveRating(review)
  const type = str(review.completion_type)
  const parts = Object.entries(subratings).filter(([key]) => (number(review[key]) ?? 0) >= 1)
  return (
    <>
      <div className={s.data} data-detail={detail}>
        {rating != null && (
          <strong>
            <IconStarFilled size={20} aria-hidden />
            {rating.toLocaleString('es-ES', { maximumFractionDigits: 2 })}
            <small>/10</small>
          </strong>
        )}
        {str(review.platform) && (
          <span>
            <IconDeviceGamepad2 aria-hidden size={17} />
            {str(review.platform)}
          </span>
        )}
        {number(review.play_time_hours) != null && (
          <span>
            <IconClockHour4 size={17} aria-hidden />
            {String(review.play_time_hours)} h
          </span>
        )}
        {type && !['none','100_percent','on_hold'].includes(type) && (
          <span>
            <IconCheck size={16} aria-hidden />
            {completionTypes[type] ?? type}
          </span>
        )}
        {number(review.progress_percent) != null && (
          <span>
            <IconChartPie size={16} aria-hidden />
            {String(review.progress_percent)} %
          </span>
        )}
        {review.is_replay === true && (
          <span>
            <IconRepeat size={16} aria-hidden />
            Rejugada {String(review.replay_number ?? 1)}
          </span>
        )}
      </div>
      {detail && !!parts.length && (
        <div className={s.parts}>
          {parts.map(([key, label]) => (
            <div key={key}>
              <span>{label}</span>
              <b>{Number(review[key]).toLocaleString('es-ES')}</b>
              <meter min="0" max="10" value={Number(review[key])} aria-label={label} />
            </div>
          ))}
        </div>
      )}
      {detail && (str(review.played_from) || str(review.played_until)) && (
        <div className={s.data}>
          <IconCalendarEvent aria-hidden size={17} />
          {str(review.played_from) && 'Inicio · ' + printedDate(str(review.played_from))}
          {str(review.played_until) && ' Fin · ' + printedDate(str(review.played_until))}
        </div>
      )}
    </>
  )
}
