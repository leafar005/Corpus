import { MediaImage } from '../../ui/MediaImage'
import {
  IconClockHour4,
  IconStarFilled,
  IconFlag,
  IconUser,
  IconRepeat,
  IconCalendarEvent,
  IconDeviceGamepad2,
  IconChartPie,
} from '@tabler/icons-react'
import { Gallery } from '../../ui/Gallery'
import { Link } from 'react-router'
import { CoverLink } from '../../ui/CoverLink'
import { statusIcons, subIcons } from '../catalog/CoverMarks'
import { PlatformLogo, platformStyle } from '../catalog/FilterChoices'
import { number, str, httpUrl, statusLabels, type Row, type Game } from '../catalog/model'
import { Art, printedDate, useCatalogTab } from '../catalog/CatalogUI'
import { subratings, effectiveRating, completionTypes, displayStatus } from './reviewModel'
import s from './summary.module.css'

export function ReviewState({ review }: { review: Row }) {
  const code = displayStatus(review.status, review.completion_type)
  if (!code) return null
  const Icon = statusIcons[code]
  return (
    <strong className={s.state} data-state={code}>
      <Icon aria-hidden size={18} /> {statusLabels[code]}
    </strong>
  )
}

export function Partners({ people, label = 'En compañía de' }: { people: Row[]; label?: string }) {
  const tab = useCatalogTab()
  if (!people.length) return null
  return (
    <div className={s.partners}>
      {label}
      {people.map((person) => {
        const name = str(person.display_name) || str(person.username) || 'Amigo'
        const avatar = httpUrl(person.avatar_url)
        return (
          <Link to={tab + '/' + person.id} key={str(person.id)} aria-label={name}>
            {avatar ? <MediaImage src={avatar} alt="" loading="lazy" /> : <IconUser size={17} aria-hidden />}
            {str(person.username) ? '@' + str(person.username) : name}
          </Link>
        )
      })}
    </div>
  )
}

function Platform({ name }: { name: string }) {
  return (
    <span className={s.platform} style={platformStyle(name)} data-platform>
      <PlatformLogo name={name} /> {name}
    </span>
  )
}

export function ReviewSummary({ review, variant }: {
  review: Row
  variant: 'full' | 'feed' | 'compact'
}) {
  const rating = effectiveRating(review)
  const platform = variant === 'compact' ? str(review.platform) : ''
  const hours = number(review.play_time_hours)
  if (rating == null && !platform && hours == null) return null
  return (
    <div className={s.data} data-variant={variant}>
      {rating != null && (
        <strong>
          <IconStarFilled size={20} aria-hidden />
          {rating.toLocaleString('es-ES', { maximumFractionDigits: 2 })}
        </strong>
      )}
      {platform && <Platform name={platform} />}
      {hours != null && (
        <span>
          <IconClockHour4 size={17} aria-hidden /> {hours} h
        </span>
      )}
    </div>
  )
}

function Categories({ review }: { review: Row }) {
  const parts = Object.entries(subratings).filter(([key]) => (number(review[key]) ?? 0) >= 1)
  if (!parts.length) return null
  return (
    <div className={s.parts}>
      {parts.map(([key, label]) => (
        <div key={key}>
          <span>{label}</span>
          <b>{Number(review[key]).toLocaleString('es-ES')}</b>
          <meter min="0" max="10" value={Number(review[key])} aria-label={label} />
        </div>
      ))}
    </div>
  )
}

function PlayDetails({ review }: { review: Row }) {
  const type = str(review.completion_type)
  const platform = str(review.platform)
  const SubIcon = subIcons[type as keyof typeof subIcons] ?? IconDeviceGamepad2
  const from = str(review.played_from)
  const until = str(review.played_until)
  return (
    <div className={s.facts}>
      {platform && <Platform name={platform} />}
      {type && !['none', '100_percent', 'on_hold'].includes(type) && (
        <span><SubIcon size={17} aria-hidden /> {completionTypes[type] ?? type}</span>
      )}
      {review.is_replay === true && (
        <span><IconRepeat size={17} aria-hidden /> Rejugada {String(review.replay_number ?? 1)}</span>
      )}
      {number(review.progress_percent) != null && (
        <span><IconChartPie size={17} aria-hidden /> {String(review.progress_percent)} %</span>
      )}
      {from && <span><IconCalendarEvent aria-hidden size={17} /> Inicio <time dateTime={from}>{printedDate(from)}</time></span>}
      {until && <span><IconFlag aria-hidden size={17} /> Fin <time dateTime={until}>{printedDate(until)}</time></span>}
    </div>
  )
}

export function ReviewBody({ review, game, partners, view, grouped = false }: {
  review: Row
  game: Game | null
  partners?: Row[]
  view: 'feed' | 'post' | 'review'
  grouped?: boolean
}) {
  const tab = useCatalogTab()
  const detail = view !== 'feed'
  const Heading = view === 'review' ? 'h1' : 'h3'
  const urls = Array.isArray(review.image_urls) ? review.image_urls.map(httpUrl).filter(Boolean) : []
  return (
    <div className={s.body} data-review={view}>
      <div className={s.game}>
        {game && (
          <CoverLink cover={game.cover} className={s.cover} to={tab + '/' + game.id} aria-label={'Abrir ficha de ' + game.title}>
            <Art src={game.cover} lazy={!detail || grouped} />
          </CoverLink>
        )}
        <div className={s.headline}>
          <Heading data-page-title>
            {game ? <Link to={tab + '/' + game.id}>{game.title}</Link> : 'Reseña'}
          </Heading>
          {!grouped && <ReviewState review={review} />}
          <ReviewSummary review={review} variant={detail ? 'full' : 'feed'} />
        </div>
        {detail && <Categories review={review} />}
      </div>
      {detail && <PlayDetails review={review} />}
      {!!partners?.length && <Partners people={partners} />}
      {str(review.comment) && <p className={s.copy}>{str(review.comment)}</p>}
      {!!urls.length && (
        <div className={s.photos} data-count={Math.min(urls.length, 4)}>
          <Gallery urls={urls} title="Foto de la reseña" />
        </div>
      )}
    </div>
  )
}
