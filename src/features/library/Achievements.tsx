import { PageBar } from '../../ui/BackButton'
import { SagaTrophy } from './SagaTrophy'
import a from './awards.module.css'
import {
  IconTrophy,
  IconLock,
  IconCheck,
  IconRosetteDiscountCheck,
} from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useInfiniteQuery } from '@tanstack/react-query'
import { getBackend } from '../../data/backend'
import { useAccount } from '../account/AccountLayout'
import { Bone } from '../../ui/Skeleton'
import { Read, useCatalogTab, useRead } from '../catalog/CatalogUI'
import { GameGrid } from '../catalog/GameGrid'
import { catalogKey, igdb } from '../catalog/api'
import { cardFields, bucketNow, pageSize } from '../catalog/queries'
import { games, str } from '../catalog/model'
import type { Row } from '../catalog/model'
import { LoadMore } from '../../ui/LoadMore'
import { readProfile, library, reviews } from './data'
import { levelProgress, finishedGames, milestone, uuid } from './profileModel'
import { awardProgress, awardTier, groupMilestones, slugOf } from './awardModel'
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
    grouped: groupMilestones(definitions.data),
    total: definitions.data.length,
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
                loadingMore={query.isFetchingNextPage}
              />
              {!list.length && <p>No hay juegos asociados.</p>}
              {query.isFetchNextPageError && <p role="alert">No se pudo cargar la siguiente página.</p>}
              <LoadMore
                hasMore={query.hasNextPage}
                loading={query.isFetchingNextPage}
                blocked={query.isFetching}
                failed={query.isFetchNextPageError}
                hideSpinner
                count={data.pages.length}
                onLoadMore={() => void query.fetchNextPage({ cancelRefetch: false })}
              />
            </>
          )
        }}
      </Read>
    </section>
  )
}
function Level({ xp }: { xp: number }) {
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
}
const rarityOrder = Object.keys(rarityLabels)
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const matchesAward = (item: Row, term: string) =>
  normalize([item.name, item.description, rarityLabels[str(item.rarity)]].join(' ')).includes(term)

const groupName = (item: Row) => str(item.name).replace(/\s*\(.*\)|\s+\d+$/g, '')
const featuredLimit = 20

export function EarnedAwards({ owner, base }: { owner: string; base: string }) {
  const data = useRead('awards', [owner], (signal) => awards(owner, signal))
  return (
    <Read query={data} pending={<Bone height="3rem" />}>
      {({ grouped, unlocked }) => {
        // Each badge opens a single progression, even when several milestones were earned.
        const byImportance = (x: Row, y: Row) =>
          rarityOrder.indexOf(str(y.rarity)) - rarityOrder.indexOf(str(x.rarity)) ||
          Number(y.xp_reward) - Number(x.xp_reward) ||
          str(unlocked.get(str(y.id))).localeCompare(str(unlocked.get(str(x.id))))
        const badges = [...grouped].flatMap(([slug, items]) => {
          const { top, count, total, tier } = awardProgress(items, unlocked)
          return top ? [{ slug, top, count, total, tier }] : []
        }).sort((x, y) => byImportance(x.top, y.top)).slice(0, featuredLimit)

        if (!badges.length) return <p className={a.empty}>Aún no hay logros desbloqueados.</p>
        return (
          <ul className={a.earned} aria-label="Logros obtenidos">
            {badges.map(({ slug, top, count, total, tier }) => {
              const label = str(top.name) + ' · ' + tier + ' · ' + count + ' de ' + total + (total === 1 ? ' hito' : ' hitos')
              return (
                <li key={slug}>
                  <Link to={base + '/' + encodeURIComponent(slug)} state={{ fromProfile: true }}
                    title={label} aria-label={label}>
                    <SagaTrophy slug={slug} tier={tier} complete={count === total} />
                  </Link>
                </li>
              )
            })}
          </ul>
        )
      }}
    </Read>
  )
}

function AwardList({ owner, base, selected }: { owner: string; base: string; selected?: string }) {
  const data = useRead('awards', [owner], (signal) => awards(owner, signal))
  const lib = useRead('library', [owner], (signal) => library(owner, signal))
  const journal = useRead('profile-reviews', [owner], (signal) => reviews(owner, signal))
  const [only, setOnly] = useState(false)
  const [search, setSearch] = useState('')
  const term = normalize(search.trim())
  const done = useMemo(() => finishedGames(lib.data ?? [], journal.data ?? []), [lib.data, journal.data])
  const progress = useRead(
    'saga-progress',
    [owner, data.dataUpdatedAt, lib.dataUpdatedAt, journal.dataUpdatedAt],
    (signal) =>
      calculateProgress(
        {
          games: done.map(sagaGame),
          groups: [...data.data!.grouped.keys()],
        },
        signal,
      ),
    Boolean(data.data && lib.data && journal.data),
  )
  return (
    <Read query={data} shape="offers">
      {({ grouped, total, unlocked }) => (
        <Read query={lib} shape="offers">
          {() => (
            <Read query={journal} shape="offers">
              {() => (
                <Read query={progress} shape="offers">
                  {(counts) => {
                    const key = selected && slugOf(selected)
                    const order = ([slug, items]: [string, Row[]]) => {
                      const count = counts.get(slug)?.length ?? 0
                      const max = Math.max(...items.map(milestone))
                      if (count >= max || items.every((it) => unlocked.has(str(it.id)))) return 1
                      return count || items.some((it) => unlocked.has(str(it.id))) ? 0 : 2
                    }
                    if (key && !grouped.has(key)) return <p>Logro no disponible.</p>
                    const matches = [...grouped].filter(([slug, list]) =>
                      key ? key === slug : (!only || list.some((it) => unlocked.has(str(it.id)))) &&
                        list.some((it) => matchesAward(it, term)),
                    )
                    return (
                      <section className={s.group + ' ' + a.section}>
                        <h2>{key ? groupName(grouped.get(key)![0]!) : 'Logros'}</h2>
                        {!key && (
                          <div className={a.total}>
                            <IconRosetteDiscountCheck aria-hidden />
                            {unlocked.size} de {total}{' '}
                            {total === 1 ? 'hito desbloqueado' : 'hitos desbloqueados'}
                            <progress
                              aria-label="Hitos desbloqueados"
                              max={total || 1}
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
                                placeholder="Nombre, descripción o rareza"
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
                        {!matches.length && <p role="status">No hay logros que coincidan con la búsqueda.</p>}
                        <div className={key ? s.group : s.awards}>
                          {matches
                            .sort(
                              (x, y) =>
                                order(x) - order(y) ||
                                Number(x[1][0]?.xp_reward) - Number(y[1][0]?.xp_reward),
                            )
                            .map(([slug, milestones]) => {
                              const matched = new Set(counts.get(slug))
                              const { count: earned, tier, total } = awardProgress(milestones, unlocked)
                              const complete = earned === total
                              const next = milestones.find(it => !unlocked.has(it.id)) ?? milestones[total - 1]!
                              return (
                                <article
                                  className={s.card + ' ' + a.award}
                                  data-detail={!!key}
                                  key={slug}
                                  data-tier={tier}
                                  data-earned={earned > 0}
                                >
                                  <div className={a.top}>
                                    <SagaTrophy slug={slug} tier={tier} complete={complete} />
                                    <div>
                                      <strong>{tier}</strong>
                                      <small>{earned} de {total} {total === 1 ? 'hito' : 'hitos'}</small>
                                    </div>
                                  </div>
                                  {!key && (
                                    <h3>
                                      <Link to={base + '/' + encodeURIComponent(slug)}>
                                        {groupName(milestones[0]!)}
                                      </Link>
                                    </h3>
                                  )}
                                  <p>{str(next.description)}</p>
                                  <span className={a.rarity}>
                                    {!complete && <>Siguiente · {awardTier(milestones.indexOf(next) + 1, total)} · </>}
                                    {rarityLabels[next.rarity] || next.rarity || 'Logro'} · +{next.xp_reward}&nbsp;XP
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
                                        {milestones.map((it, i) => {
                                          const obtained = unlocked.has(it.id)
                                          const rank = awardTier(i + 1, total)
                                          return (
                                            <li key={it.id} data-earned={obtained} data-tier={obtained ? rank : 'Bloqueado'}>
                                              {obtained ? (
                                                <IconCheck aria-hidden />
                                              ) : (
                                                <IconLock aria-hidden />
                                              )}
                                              <div>
                                                <strong>{rank}</strong> · {it.name}
                                                <small>{str(it.description)}</small>
                                                {obtained
                                                  ? 'Desbloqueado ' + unlocked.get(it.id)?.slice(0, 10)
                                                  : 'Pendiente'}
                                              </div>
                                              <b>+{String(it.xp_reward)} XP</b>
                                            </li>
                                          )
                                        })}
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
  const mine = owner === account.user.id
  const person = useRead('profile', [owner], (signal) => readProfile(owner, mine, signal),
    uuid.test(owner) && (!mine || !achievementId))
  const fromProfile = useLocation().state?.fromProfile === true
  const backToList = achievementId && !fromProfile
  if (!uuid.test(owner)) return <h1>Perfil no disponible</h1>
  const profile = tab + (userId ? '/' + userId : '')
  const base = profile + '/logros'
  return (
    <div className={s.page}>
      <PageBar to={backToList ? base : profile} historyBack={fromProfile}
        label={backToList ? 'Volver a logros' : 'Volver al perfil'} />
      <div className={a.title}>
        <h1>Progresión y logros</h1>
        {!mine && person.data && (
          <Link to={profile}>
            {person.data.username ? '@' + person.data.username : person.data.display_name}
          </Link>
        )}
      </div>
      {!achievementId && (
        <Read query={person}>{(row) => row && <Level xp={Number(row.xp) || 0} />}</Read>
      )}
      <AwardList owner={owner} selected={achievementId} base={base} />
    </div>
  )
}
