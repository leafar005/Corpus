import { PageBar } from '../../ui/BackButton'
import { SagaTrophy, sagaStyle } from './SagaTrophy'
import a from './awards.module.css'
import {
  IconTrophy,
  IconSearch,
  IconLock,
  IconCheck,
  IconRosetteDiscountCheck,
} from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useInfiniteQuery } from '@tanstack/react-query'
import { getBackend } from '../../data/backend'
import { useAccount } from '../account/AccountLayout'
import { Read, printedDate, useCatalogTab, useRead } from '../catalog/CatalogUI'
import { GameGrid } from '../catalog/GameGrid'
import { catalogKey, igdb } from '../catalog/api'
import { cardFields, bucketNow, pageSize } from '../catalog/queries'
import { games, str } from '../catalog/model'
import type { Row } from '../catalog/model'
import { Button } from '../../ui/Primitives'
import { readProfile, library, reviews } from './data'
import { levelProgress, finishedGames, milestone, uuid } from './profileModel'
import { slugOf } from './Unlock'
export { slugOf }
import { sagaGame, sagaCatalog } from './sagas'
import { calculateProgress } from './sagaProgress'
import s from './library.module.css'

const rarityLabels: Record<string, string> = {
  common: 'Común',
  uncommon: 'Poco común',
  rare: 'Raro',
  epic: 'Épico',
  legendary: 'Legendario',
}
async function awards(owner: string, signal: AbortSignal) {
  const db = getBackend()
  const [definitions, unlocked] = await Promise.all([
    db
      .from('achievements')
      .select('id,name,description,category,xp_reward,rarity,icon_name,saga_target')
      .order('xp_reward')
      .limit(500)
      .abortSignal(signal)
      .throwOnError(),
    db
      .from('user_achievements')
      .select('achievement_id,unlocked_at')
      .eq('user_id', owner)
      .abortSignal(signal)
      .throwOnError(),
  ])
  return {
    definitions: definitions.data,
    unlocked: new Map(unlocked.data.map((a) => [a.achievement_id, a.unlocked_at])),
  }
}
function SagaCatalog({ slug, completed }: { slug: string; completed: ReadonlySet<number> }) {
  const config = sagaCatalog[slug]
  const query = useInfiniteQuery({
    queryKey: catalogKey('saga-catalog', slug),
    enabled: Boolean(config),
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const conditions: string[] = []
      if (config?.companyId) {
        const developerOnly = [37, 129, 1012, 26, 56, 305, 401, 908, 170, 769].includes(config.companyId)
        conditions.push(
          '(involved_companies.company = ' +
            config.companyId +
            (developerOnly ? ' & involved_companies.developer = true' : '') +
            ')',
        )
      }
      if (config?.collectionId)
        conditions.push(
          '(collection = ' + config.collectionId + ' | collections = (' + config.collectionId + '))',
        )
      for (const id of [config?.franchiseId, config?.franchiseId2].filter(Boolean))
        conditions.push('(franchise = ' + id + ' | franchises = (' + id + '))')
      const result = await igdb(
        'fields ' +
          cardFields +
          '; where (' +
          conditions.join(' | ') +
          ') & cover != null & game_type = (0,8,9,10,11) & first_release_date <= ' +
          bucketNow() +
          '; sort total_rating_count desc; limit ' +
          pageSize +
          '; offset ' +
          pageParam +
          ';',
        signal,
      )
      return { games: games(result), next: result.length === pageSize ? pageParam + pageSize : undefined }
    },
    getNextPageParam: (page) => page.next,
  })
  if (!config) return null
  return (
    <section className={s.group}>
      <h3>Catálogo asociado</h3>
      <Read query={query}>
        {(data) => {
          const list = [...new Map(data.pages.flatMap((p) => p.games).map((g) => [g.id, g])).values()].filter(
            (g) => {
              const title = g.title.toLowerCase()
              if (
                config.companyId === 37 &&
                /god of war|grand theft auto|gta |warcraft|baldurs gate|half-life/.test(title)
              )
                return false
              return (
                !(config.collectionId || config.franchiseId) ||
                !/smash bros|project x zone|vs\.? capcom|all-stars|fortnite|dead by daylight|teppen|poker night|nintendo land|cross tag/.test(
                  title,
                )
              )
            },
          )
          return (
            <>
              <GameGrid
                list={list.sort((a, b) => Number(completed.has(b.id)) - Number(completed.has(a.id)))}
              />
              {!list.length && <p>No hay juegos asociados.</p>}
              {query.hasNextPage && (
                <Button disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                  Cargar más juegos
                </Button>
              )}
            </>
          )
        }}
      </Read>
    </section>
  )
}
function Level({ owner }: { owner: string }) {
  const mine = useAccount().user.id === owner
  const query = useRead('profile', [owner], (signal) => readProfile(owner, mine, signal))
  return (
    <Read query={query}>
      {(person) => {
        if (!person) return null
        const xp = Number(person.xp) || 0
        const { level, current, required } = levelProgress(xp)
        return (
          <section className={a.level}>
            <div className={a.badge}>
              <IconTrophy size={36} aria-hidden />
              <strong>{level}</strong>
            </div>
            <div>
              <h2>Nivel {level}</h2>
              <strong>{xp.toLocaleString('es-ES')} XP totales</strong>
              <progress value={current} max={required} aria-label="Progreso de nivel" />
              <small>
                {current} / {required} XP · Faltan {required - current} XP para el nivel {level + 1}
              </small>
            </div>
            <details>
              <summary>¿Cómo ganar XP?</summary>
              <dl>
                {[
                  ['Crear tu cuenta', '50 XP'],
                  ['Añadir un juego a tu biblioteca', '5 XP'],
                  ['Terminar un juego', '20 XP'],
                  ['Escribir una reseña', '10 XP'],
                  ['Desbloquear un logro', 'Según el logro'],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </section>
        )
      }}
    </Read>
  )
}
const rarityOrder = Object.keys(rarityLabels)
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function EarnedAwards({ owner, base }: { owner: string; base: string }) {
  const data = useRead('awards', [owner], (signal) => awards(owner, signal))
  const [search, setSearch] = useState('')
  const term = normalize(search.trim())
  return (
    <section className={s.group}>
      <h2 className="srOnly">Logros</h2>
      <label className={a.filter}>
        <IconSearch size={19} aria-hidden />
        <input type="search" aria-label="Buscar logro" placeholder="Buscar logro…"
          value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      <Read query={data} shape="offers">
        {({ definitions, unlocked }) => {
          const earned = definitions.filter((item) => unlocked.has(item.id))
          const matches = earned
            .filter((item) => normalize([item.name, item.description, rarityLabels[str(item.rarity)]].join(' ')).includes(term))
            .sort((x, y) =>
              rarityOrder.indexOf(str(y.rarity)) - rarityOrder.indexOf(str(x.rarity)) ||
              Number(y.xp_reward) - Number(x.xp_reward) ||
              str(unlocked.get(y.id)).localeCompare(str(unlocked.get(x.id))),
            )
          if (!earned.length) return <p>Aún no hay logros desbloqueados.</p>
          if (!matches.length) return <p>No hay logros que coincidan con la búsqueda.</p>
          return (
            <ul className={a.earned} aria-label="Logros obtenidos">
              {matches.map((item) => {
                const slug = slugOf(item.id)
                const date = str(unlocked.get(item.id)).slice(0, 10)
                return (
                  <li key={item.id}>
                    <Link to={base + '/' + encodeURIComponent(slug)} style={sagaStyle(slug)}>
                      <SagaTrophy slug={slug} earned={1} total={1} />
                      <div>
                        <small>{rarityLabels[str(item.rarity)] ?? 'Logro'} · +{item.xp_reward}&nbsp;XP</small>
                        <h3>{item.name}</h3>
                        <p>{item.description}</p>
                        {date && <time dateTime={date}>{printedDate(date)}</time>}
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )
        }}
      </Read>
    </section>
  )
}

function AwardList({ owner, base, selected }: { owner: string; base: string; selected?: string }) {
  const data = useRead('awards', [owner], (signal) => awards(owner, signal))
  const lib = useRead('library', [owner], (signal) => library(owner, signal))
  const journal = useRead('profile-reviews', [owner], (signal) => reviews(owner, signal))
  const [only, setOnly] = useState(false)
  const [search, setSearch] = useState('')
  const done = useMemo(() => finishedGames(lib.data ?? [], journal.data ?? []), [lib.data, journal.data])
  const progress = useRead(
    'saga-progress',
    [owner, data.dataUpdatedAt, lib.dataUpdatedAt, journal.dataUpdatedAt],
    (signal) =>
      calculateProgress(
        {
          games: done.map(sagaGame),
          groups: [...new Set(data.data!.definitions.map((a) => slugOf(a.id)))],
        },
        signal,
      ),
    Boolean(data.data && lib.data && journal.data),
  )
  return (
    <Read query={data} shape="offers">
      {({ definitions, unlocked }) => (
        <Read query={lib} shape="offers">
          {() => (
            <Read query={journal} shape="offers">
              {() => (
                <Read query={progress} shape="offers">
                  {(counts) => {
                    const grouped = new Map<string, Row[]>()
                    for (const award of definitions) {
                      const key = slugOf(award.id)
                      const list = grouped.get(key) ?? []
                      list.push(award)
                      grouped.set(key, list)
                    }
                    const key = selected && slugOf(selected)
                    const order = ([slug, items]: [string, Row[]]) => {
                      const count = counts.get(slug)?.length ?? 0
                      const max = Math.max(...items.map(milestone))
                      if (count >= max || items.every((it) => unlocked.has(str(it.id)))) return 1
                      return count || items.some((it) => unlocked.has(str(it.id))) ? 0 : 2
                    }
                    if (key && !grouped.has(key)) return <p>Logro no disponible.</p>
                    return (
                      <section className={s.group + ' ' + a.section}>
                        <h2>{key ? str(grouped.get(key)?.[0]?.name) : 'Logros'}</h2>
                        {!key && (
                          <div className={a.total}>
                            <IconRosetteDiscountCheck aria-hidden />
                            {unlocked.size} de {definitions.length}{' '}
                            {definitions.length === 1 ? 'hito desbloqueado' : 'hitos desbloqueados'}
                            <progress
                              aria-label="Hitos desbloqueados"
                              max={definitions.length || 1}
                              value={unlocked.size}
                            />
                          </div>
                        )}
                        {key ? (
                          <Link to={base}>Todos los logros</Link>
                        ) : (
                          <div className={a.search}>
                            <label>
                              Buscar logro{' '}
                              <input
                                type="search"
                                placeholder="Nombre del logro"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                              />
                            </label>
                            <label>
                              <input
                                type="checkbox"
                                checked={only}
                                onChange={(e) => setOnly(e.target.checked)}
                              />{' '}
                              Solo desbloqueados
                            </label>
                          </div>
                        )}
                        <div className={key ? s.group : s.awards}>
                          {[...grouped]
                            .sort(
                              (x, y) =>
                                order(x) - order(y) ||
                                Number(x[1][0]?.xp_reward) - Number(y[1][0]?.xp_reward),
                            )
                            .filter(([slug, list]) =>
                              key
                                ? key === slug
                                : (!only || list.some((it) => unlocked.has(str(it.id)))) &&
                                  list.some((it) =>
                                    str(it.name).toLowerCase().includes(search.toLowerCase()),
                                  ),
                            )
                            .map(([slug, list]) => {
                              const milestones = [...list].sort((a, b) => milestone(a) - milestone(b))
                              const matched = new Set(counts.get(slug))
                              const earned = milestones.filter((it) => unlocked.has(str(it.id))).length
                              const next =
                                milestones.find((it) => !unlocked.has(str(it.id))) ??
                                milestones[milestones.length - 1]!
                              return (
                                <article
                                  className={s.card + ' ' + a.award}
                                  data-detail={!!key}
                                  key={slug}
                                  style={sagaStyle(slug)}
                                  data-earned={earned > 0}
                                >
                                  <div className={a.top}>
                                    <SagaTrophy slug={slug} earned={earned} total={milestones.length} />
                                    <b>+{String(next.xp_reward)} XP</b>
                                  </div>
                                  {!key && (
                                    <h3>
                                      <Link to={base + '/' + encodeURIComponent(slug)}>
                                        {str(milestones[0]?.name).replace(/\s*\(.*\)|\s+\d+$/g, '')}
                                      </Link>
                                    </h3>
                                  )}
                                  <p>{str(next.description)}</p>
                                  <span className={a.rarity}>
                                    {rarityLabels[str(next.rarity)] || str(next.rarity) || 'Logro'} · {earned}{' '}
                                    / {milestones.length} {milestones.length === 1 ? 'hito' : 'hitos'}
                                  </span>
                                  {(sagaCatalog[slug] ||
                                    milestones.length > 1 ||
                                    matched.size > 0 ||
                                    slug === 'lone_wolf') && (
                                    <label>
                                      Progreso · {matched.size} / {milestone(next)}{' '}
                                      <progress value={matched.size} max={Math.max(1, milestone(next))} />
                                    </label>
                                  )}
                                  {key && (
                                    <>
                                      <h3>Progreso de la saga</h3>
                                      <ul className={a.steps}>
                                        {milestones.map((it) => (
                                          <li key={str(it.id)} data-earned={unlocked.has(str(it.id))}>
                                            {unlocked.has(str(it.id)) ? (
                                              <IconCheck aria-hidden />
                                            ) : (
                                              <IconLock size={19} aria-hidden />
                                            )}
                                            <div>
                                              <strong>{str(it.name)}</strong>
                                              <small>{str(it.description)}</small>
                                              {unlocked.has(str(it.id))
                                                ? 'Desbloqueado ' + unlocked.get(str(it.id))?.slice(0, 10)
                                                : 'Pendiente'}
                                            </div>
                                            <b>+{String(it.xp_reward)} XP</b>
                                          </li>
                                        ))}
                                      </ul>
                                      <h3>Juegos completados</h3>
                                      {matched.size ? (
                                        <GameGrid list={done.filter((g) => matched.has(g.id))} />
                                      ) : (
                                        <p>Todavía no hay juegos completados de esta saga.</p>
                                      )}
                                      <SagaCatalog slug={slug} completed={matched} />
                                    </>
                                  )}
                                </article>
                              )
                            })}
                        </div>
                      </section>
                    )
                  }}
                </Read>
              )}
            </Read>
          )}
        </Read>
      )}
    </Read>
  )
}
export function Achievements() {
  const { userId, achievementId } = useParams()
  const tab = useCatalogTab()
  const account = useAccount()
  const owner = userId ?? account.user.id
  if (!uuid.test(owner)) return <h1>Perfil no disponible</h1>
  const base = tab + (userId ? '/' + userId : '') + '/logros'
  return (
    <div className={s.page}>
      <PageBar to={achievementId ? base : tab + (userId ? '/' + userId : '')} label={achievementId ? 'Volver a logros' : 'Volver al perfil'} />
      <h1>Progresión y logros</h1>
      {!achievementId && <Level owner={owner} />}
      <AwardList owner={owner} selected={achievementId} base={base} />
    </div>
  )
}
