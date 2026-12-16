import {
  IconClock,
  IconStar,
  IconHeart,
  IconDeviceGamepad2,
  IconChecks,
  IconMessageCircle,
} from '@tabler/icons-react'
import { PlatformLogo, platformStyle } from './FilterChoices'
import d from './detail.module.css'
import { Link } from 'react-router'
import { defaults, normalizedOrder, sectionLabels } from '../../data/settingsModel'
import { useAccount } from '../account/AccountLayout'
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
function Score({ game, auth }: { game: Game; auth: boolean }) {
  const query = useRead('metacritic', [game.id, auth], (signal) => meta(game, auth, signal))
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
function Time({ game, auth, source }: { game: Game; auth: boolean; source: string }) {
  const query = useRead('time', [game.id, source, auth], (signal) => timeToBeat(game, source, auth, signal))
  return (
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
        ) : (
          <p>Sin estimación disponible.</p>
        )
      }
    </Read>
  )
}
function Stats({ id }: { id: number }) {
  const query = useRead('stash-stats', [id], (signal) => stashStats(id, signal))
  return (
    <Read query={query}>
      {(data) =>
        data ? (
          <ul className={d.metrics}>
            {(
              [
                ['stash_rating', 'Nota de Stash'],
                ['want_count', 'Lo quieren'],
                ['playing_count', 'Jugando'],
                ['played_count', 'Han jugado'],
                ['reviews_count', 'Reseñas'],
              ] as const
            ).map(([key, label], i) => {
              const Icon = [IconStar, IconHeart, IconDeviceGamepad2, IconChecks, IconMessageCircle][i]!
              return (
                data[key] != null && (
                  <li key={key}>
                    <Icon size={23} aria-hidden />
                    {label} · {String(data[key])}
                  </li>
                )
              )
            })}
          </ul>
        ) : (
          <p>Sin estadísticas disponibles.</p>
        )
      }
    </Read>
  )
}
export function DetailInfo({ game }: { game: Game }) {
  const auth = Boolean(useAccount().user)
  const settings = useCatalogSettings()
  const order = normalizedOrder(settings.info_tab_order, defaults.info_tab_order).filter(
    (key) => !settings.info_tab_hidden.includes(key),
  )
  const tags = [...game.genres, ...game.themes, ...game.modes, ...game.perspectives]
  return (
    <div className={s.info}>
      {order.map((key) => {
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
                {[...new Set(tags)].map((tag) => (
                  <span key={tag}>{tag}</span>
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
            content = <p className={s.copy}>{game.summary || 'Sin sinopsis disponible.'}</p>
            break
          case 'metacritic':
            content = <Score game={game} auth={auth && game.id > 0} />
            break
          case 'hltb':
            content = game.id > 0 && <Time game={game} auth={auth} source={settings.time_source_pref} />
            break
          case 'stash_stats':
            content = auth && game.id > 0 && <Stats id={game.id} />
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
