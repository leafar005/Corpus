import type { ReactNode } from 'react'
import { printedDate } from '../catalog/CatalogUI'
import type { Row } from '../catalog/model'
import { localDay } from '../library/reviewModel'
import { Person } from './Friends'
import { activityAge } from './model'
import s from './social.module.css'

export function AuthorHeader({
  id,
  person,
  created,
  isAuthor,
  compact,
  actions,
}: {
  id: string
  person: Row
  created: string
  isAuthor?: boolean
  compact?: boolean
  actions?: ReactNode
}) {
  const date = printedDate(localDay(created))
  const relative = activityAge(created)
  if (compact) {
    return (
      <header className={s.commentHeader} data-review-author>
        <div className={s.authorLead}>
          <Person id={id} person={person} compact />
          {isAuthor && <small className={s.authorBadge}>Autor</small>}
          {relative && (
            <time dateTime={created} title={date || undefined}>
              {relative}
            </time>
          )}
        </div>
        {actions && <div className={s.commentActions}>{actions}</div>}
      </header>
    )
  }
  return (
    <header className={s.byline} data-review-author>
      <div className={s.authorLead}>
        <Person id={id} person={person} />
        {isAuthor && <small className={s.authorBadge}>Autor</small>}
      </div>
      {relative && (
        <div className={s.metadata}>
          <time dateTime={created} title={date || undefined}>
            {relative}
          </time>
        </div>
      )}
    </header>
  )
}
