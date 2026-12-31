import { printedDate } from '../catalog/CatalogUI'
import type { Row } from '../catalog/model'
import { localDay } from '../library/reviewModel'
import { Person } from './Friends'
import s from './social.module.css'

const shortDate = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'UTC' })

export function AuthorHeader({ id, person, created, isAuthor }: {
  id: string
  person: Row
  created: string
  isAuthor?: boolean
}) {
  const day = localDay(created)
  const date = printedDate(day)
  return (
    <header className={s.byline} data-review-author>
      <Person id={id} person={person} />
      <div className={s.metadata}>
        {isAuthor && <small className={s.authorBadge}>Autor</small>}
        {date && (
          <time dateTime={created} title={date} aria-label={date}>
            <span>{date}</span>
            <span>{shortDate.format(new Date(day))}</span>
          </time>
        )}
      </div>
    </header>
  )
}
