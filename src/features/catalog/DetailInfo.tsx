import {
  IconClock,
  IconStar,
  IconHeart,
  IconDeviceGamepad2,
  IconChecks,
  IconMessageCircle,
} from '@tabler/icons-react'
import { translateGenre, translateMode, translatePerspective, translateTheme } from './filterOptions'
import { PlatformLogo, platformStyle } from './FilterChoices'
import d from './detail.module.css'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { defaults, normalizedOrder, sectionLabels } from '../../data/settingsModel'
import { catalogKey } from './api'
import { meta, stashStats, timeToBeat } from './detailRepository'
import { Read, useCatalogSettings, useRead } from './CatalogUI'
import { httpUrl, number } from './model'
import type { Game } from './model'
import type { GroupKind } from './queries'
import s from './catalog.module.css'

export function GroupLink({ item, kind }: { item: { name: string; id?: number }; kind: GroupKind }) {
  return item.id && item.id > 0 ? (
    <Link to={'/buscar/grupo/' + kind + '/' + item.id + '?nombre=' + encodeURIComponent(item.name)}>
      {item.name}
    </Link>
  ) : (
    <span>{item.name}</span>
  )
}
function Score({ game }: { game: Game }) {
  const query = useRead('metacritic', [game.id], (signal) => meta(game, signal))
  return (
    <Read query={query}>
      {(raw) => (
        <div className={s.row}>
          {(
            [
              ['Metascore', number(raw.metascore), 100, number(raw.critic_review_count)],
              ['Usuarios', number(raw.user_score), 10, number(raw.user_rating_count)],
            ] as const
          ).map(([label, score, max, count]) => {
            const fraction = score == null ? undefined : score / max
            return (
              <div key={label} className={d.score}>
                <strong
                  data-user={max === 10}
                  data-grade={
                    fraction == null ? 'none' : fraction >= 0.75 ? 'high' : fraction >= 0.5 ? 'mid' : 'low'
                  }
                >
                  {score == null ? '—' : max === 10 ? score.toFixed(1) : score}
                </strong>
                <span>
                  {label}
                  <small>
                    {score == null
                      ? 'Sin nota'
                      : count == null
                        ? 'Sobre ' + max
                        : count.toLocaleString('es-ES') + (max === 100 ? ' críticas' : ' valoraciones')}
                  </small>
                </span>
              </div>
            )
          })}
          {httpUrl(raw.url) && (
            <a href={httpUrl(raw.url)} target="_blank" rel="noreferrer">
              Metacritic
            </a>
          )}
        </div>
      )}
    </Read>
  )
}
function Time({ game, source }: { game: Game; source: string }) {
  const query = useRead('time', [game.id, source], (signal) => timeToBeat(game, source, signal))
  if (query.data === null) return null
  return (
    <section className={s.section} data-field="hltb">
      <h2>{sectionLabels.hltb}</h2>
      <Read query={query}>
        {(time) =>
          time ? (
            <div>
              <p>{time.source}</p>
              <ul className={d.metrics}>
                {time.values.map(
                  (v, i) =>
                    number(v) !== undefined && (
                      <li key={i}>
                        <IconClock size={23} aria-hidden />
                        {['Historia principal', 'Historia y extras', 'Completar todo'][i]} ·{' '}
                        {Number(v).toLocaleString('es-ES', { maximumFractionDigits: 1 })} h
                      </li>
                    ),
                )}
              </ul>
            </div>
          ) : null
        }
      </Read>
    </section>
  )
}
function Stats({ id }: { id: number }) {
  const client = useQueryClient()
  const query = useRead('stash-stats', [id], (signal) =>
    stashStats(id, signal, (fresh) => client.setQueryData(catalogKey('stash-stats', id), fresh)),
  )
  const metricsFor = (data: Awaited<ReturnType<typeof stashStats>>) =>
    (
      [
        ['stash_rating', 'Nota de Stash', IconStar],
        ['want_count', 'Lo quieren', IconHeart],
        ['playing_count', 'Jugando', IconDeviceGamepad2],
        ['played_count', 'Han jugado', IconChecks],
        ['reviews_count', 'Reseñas', IconMessageCircle],
      ] as const
    ).filter(([key]) => number(data?.[key]) !== undefined)
  if (query.data !== undefined && metricsFor(query.data).length === 0) return null
  return (
    <section className={s.section} data-field="stash_stats">
      <h2>{sectionLabels.stash_stats}</h2>
      <Read query={query}>
        {(data) => {
          const metrics = metricsFor(data)
          return metrics.length > 0 ? (
            <ul className={d.metrics}>
              {metrics.map(([key, label, Icon]) => {
                const raw = data?.[key]
                const formatted =
                  key === 'stash_rating'
                    ? Number(raw).toLocaleString('es-ES', { maximumFractionDigits: 1 })
                    : String(raw)
                return (
                  <li key={key} data-stat={key}>
                    <Icon size={23} aria-hidden />
                    {label} · {formatted}
                  </li>
                )
              })}
            </ul>
          ) : null
        }}
      </Read>
    </section>
  )
}
type TagChip = { label: string; kind: 'genre' | 'theme' | 'mode' | 'perspective' }
function detailTags(game: Game): TagChip[] {
  const raw: TagChip[] = [
    ...game.genres.map((v) => ({ label: translateGenre(v), kind: 'genre' as const })),
    ...game.themes.map((v) => ({ label: translateTheme(v), kind: 'theme' as const })),
    ...game.modes.map((v) => ({ label: translateMode(v), kind: 'mode' as const })),
    ...game.perspectives.map((v) => ({ label: translatePerspective(v), kind: 'perspective' as const })),
  ]
  const seen = new Set<string>()
  const unique: TagChip[] = []
  for (const tag of raw) {
    if (!tag.label || seen.has(tag.label)) continue
    seen.add(tag.label)
    unique.push(tag)
  }
  return unique
}
export function DetailInfo({ game }: { game: Game }) {
  const settings = useCatalogSettings()
  const order = normalizedOrder(settings.info_tab_order, defaults.info_tab_order).filter(
    (key) => !settings.info_tab_hidden.includes(key),
  )
  const tags = detailTags(game)
  return (
    <div className={s.info}>
      {order.map((key) => {
        if (key === 'hltb') return game.id > 0 ? <Time key={key} game={game} source={settings.time_source_pref} /> : null
        if (key === 'stash_stats') return game.id > 0 ? <Stats key={key} id={game.id} /> : null
        let content
        switch (key) {
          case 'franchise':
            content =
              game.collections.length || game.franchises.length ? (
                <div className={s.row}>
                  {game.collections.map((item) => (
                    <GroupLink key={'c' + item.name} item={item} kind="coleccion" />
                  ))}
                  {game.franchises.map((item) => (
                    <GroupLink key={'f' + item.name} item={item} kind="franquicia" />
                  ))}
                </div>
              ) : null
            break
          case 'genres_themes':
            content = tags.length > 0 && (
              <div className={d.chips}>
                {tags.map((tag) => (
                  <span key={tag.label} data-tag={tag.kind}>
                    {tag.label}
                  </span>
                ))}
              </div>
            )
            break
          case 'platforms':
            content = game.platforms.length > 0 && (
              <div className={d.chips}>
                {game.platforms.map((platform) => (
                  <span key={platform} style={platformStyle(platform)} data-platform>
                    <PlatformLogo name={platform} />
                    {platform}
                  </span>
                ))}
              </div>
            )
            break
          case 'engine':
            content = game.engines.join(' · ')
            break
          case 'summary':
            content = game.summary.trim() ? <p className={s.copy}>{game.summary}</p> : null
            break
          case 'metacritic':
            content = <Score game={game} />
            break
        }
        return content ? (
          <section key={key} className={s.section} data-field={key}>
            <h2>{sectionLabels[key]}</h2>
            {content}
          </section>
        ) : null
      })}
    </div>
  )
}
