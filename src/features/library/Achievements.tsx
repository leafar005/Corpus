import { IconAward } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useInfiniteQuery } from '@tanstack/react-query'
import { getBackend } from '../../data/backend'
import { useAccount } from '../account/AccountLayout'
import { PrivateEntry } from '../account/AccountPages'
import { Read, useCatalogTab, useRead } from '../catalog/CatalogUI'
import { GameGrid } from '../catalog/GameGrid'
import { catalogKey, igdb } from '../catalog/api'
import { cardFields, bucketNow, pageSize } from '../catalog/queries'
import { games, str } from '../catalog/model'
import type { Row } from '../catalog/model'
import { Button } from '../../ui/Primitives'
import { library, reviews } from './data'
import { finishedGames, milestone, uuid } from './profileModel'
import { sagaGame, sagaCatalog } from './sagas'
import { calculateProgress } from './sagaProgress'
import s from './library.module.css'

export const slugOf = (id: string) => id.replace(/_(\d+|all)$/, '')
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
function SagaCatalog({ slug }: { slug: string }) {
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
        conditions.push('(collection = ' + config.collectionId + ' | collections = (' + config.collectionId + '))')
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
              <GameGrid list={list} />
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
export function AwardList({ owner, base, selected }: { owner: string; base: string; selected?: string }) {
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
    <Read query={data}>
      {({ definitions, unlocked }) => (
        <Read query={lib}>
          {() => (
            <Read query={journal}>
              {() => (
                <Read query={progress}>
                  {(counts) => {
                    const grouped = new Map<string, Row[]>()
                    for (const award of definitions) {
                      const key = slugOf(award.id)
                      const list = grouped.get(key) ?? []
                      list.push(award)
                      grouped.set(key, list)
                    }
                    const key = selected && slugOf(selected)
                    if (key && !grouped.has(key)) return <p>Logro no disponible.</p>
                    return (
                      <section className={s.group}>
                        <h2>{key ? str(grouped.get(key)?.[0]?.name) : 'Logros'}</h2>
                        <p>
                          {unlocked.size} de {definitions.length} hitos desbloqueados
                        </p>
                        {key ? (
                          <Link to={base}>Todos los logros</Link>
                        ) : (
                          <div className={s.row}>
                            <label>
                              Buscar logro <input value={search} onChange={(e) => setSearch(e.target.value)} />
                            </label>
                            <label>
                              <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />{' '}
                              Solo desbloqueados
                            </label>
                          </div>
                        )}
                        <div className={key ? s.group : s.awards}>
                          {[...grouped]
                            .filter(([slug, list]) =>
                              key
                                ? key === slug
                                : (!only || list.some((it) => unlocked.has(str(it.id)))) &&
                                  list.some((it) => str(it.name).toLowerCase().includes(search.toLowerCase())),
                            )
                            .map(([slug, list]) => {
                              const milestones = [...list].sort((a, b) => milestone(a) - milestone(b))
                              const matched = new Set(counts.get(slug))
                              const next =
                                milestones.find((it) => !unlocked.has(str(it.id))) ??
                                milestones[milestones.length - 1]!
                              return (
                                <article
                                  className={s.card}
                                  key={slug}
                                  data-earned={milestones.some((it) => unlocked.has(str(it.id)))}
                                >
                                  <IconAward size={32} aria-hidden />
                                  {!key && (
                                    <h3>
                                      <Link to={base + '/' + encodeURIComponent(slug)}>
                                        {str(milestones[0]?.name).replace(/\s*\(.*\)|\s+\d+$/g, '')}
                                      </Link>
                                    </h3>
                                  )}
                                  <p>{str(next.description)}</p>
                                  <span>
                                    {str(next.rarity)} · {String(next.xp_reward)} XP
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
                                      <ul>
                                        {milestones.map((it) => (
                                          <li key={str(it.id)}>
                                            {str(it.name)} ·{' '}
                                            {unlocked.has(str(it.id))
                                              ? 'Desbloqueado ' + unlocked.get(str(it.id))?.slice(0, 10)
                                              : 'Pendiente'}
                                          </li>
                                        ))}
                                      </ul>
                                      <h3>Juegos completados</h3>
                                      {matched.size ? (
                                        <GameGrid list={done.filter((g) => matched.has(g.id))} />
                                      ) : (
                                        <p>Todavía no hay juegos completados de esta saga.</p>
                                      )}
                                      <SagaCatalog slug={slug} />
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
  const owner = userId ?? account.user?.id
  if (!owner) return <PrivateEntry />
  if (!uuid.test(owner)) return <h1>Perfil no disponible</h1>
  return (
    <div className={s.page}>
      <h1>Logros de Corpus</h1>
      <AwardList owner={owner} selected={achievementId} base={tab + (userId ? '/' + userId : '') + '/logros'} />
    </div>
  )
}
