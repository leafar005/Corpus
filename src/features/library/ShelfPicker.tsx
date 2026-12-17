import { useMemo, useState } from 'react'
import { getBackend } from '../../data/backend'
import { Button } from '../../ui/Primitives'
import { Read, useRead } from '../catalog/CatalogUI'
import { PlatformLogo } from '../catalog/FilterChoices'
import { str, type Game, type Row } from '../catalog/model'
import { allPages, library, useLibraryAction } from './data'
import { putBoxes } from './collections'
import { LibraryPicker } from './LibraryPicker'
import { platforms } from './platforms'
import { compatible, platformId, shelfOptions } from './shelfModel'
import s from './library.module.css'

type PickerProps = { owner: string; boxes: Row[]; close: () => void }

function useShelfOptions(owner: string, boxes: Row[]) {
  const games = useRead('library', [owner], (signal) => library(owner, signal))
  const reviews = useRead('shelf-platforms', [owner], (signal) =>
    allPages((a, b) =>
      getBackend()
        .from('reviews')
        .select('game_id,platform')
        .eq('user_id', owner)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(a, b)
        .abortSignal(signal),
    ),
  )
  const options = useMemo(
    () => shelfOptions(games.data ?? [], boxes, reviews.data ?? []),
    [games.data, boxes, reviews.data],
  )
  return { games, reviews, options }
}

export function EditPlatforms({ owner, boxes, game, close }: PickerProps & { game: Game }) {
  const { games, reviews, options } = useShelfOptions(owner, boxes)
  const action = useLibraryAction(owner)
  const option = options.find((item) => item.game.id === game.id)
  // Keep the original spelling of legacy rows. Only change editions present when the editor opened.
  const [original] = useState(() => boxes.filter((box) => Number(box.game_id) === game.id)
    .map((box) => str(box.platform_name)))
  const key = (name: string) => platformId(name) ?? name
  const owned = new Set(original.map(key))
  const [selected, setSelected] = useState([...owned])
  const added = selected.filter((id) => !owned.has(id))
  const removed = original.filter((name) => !selected.includes(key(name)))
  const choices = new Map(platforms.map((p) => [p.id, p.label]))
  for (const id of owned) if (!choices.has(id)) choices.set(id, id)
  const rank = (id: string) => owned.has(id) ? 3 : option?.suggested.has(id) ? 2 : Number(compatible(game.platforms, id))
  async function save() {
    if (added.length && option) await putBoxes(owner, [game.id], added)
    if (removed.length) {
      await getBackend().from('user_game_platforms').delete().eq('user_id', owner)
        .eq('game_id', game.id).in('platform_name', removed).throwOnError()
    }
  }
  return (
    <div className={s.form + ' ' + s.addEditions}>
      <Read query={games}>{() => <Read query={reviews}>{() => (
        <fieldset className={s.systems} disabled={action.busy}>
          <legend>Plataformas de la estantería</legend>
          {[...choices].sort(([a], [b]) => rank(b) - rank(a)).map(([id, name]) => (
            <label key={id}>
              <input type="checkbox" checked={selected.includes(id)} disabled={!option && !owned.has(id)}
                onChange={(e) => setSelected(e.target.checked ? [...selected, id] : selected.filter((p) => p !== id))} />
              <PlatformLogo name={id} /> {name}
              {option?.suggested.has(id) ? ' · Sugerido' : !owned.has(id) && compatible(game.platforms, id) ? ' · Compatible' : ''}
            </label>
          ))}
        </fieldset>
      )}</Read>}</Read>
      {games.isSuccess && !option && <p>Solo puedes añadir ediciones de juegos terminados o platinados.</p>}
      {!!removed.length && <p>Se retirarán de la estantería · {removed.join(', ')}</p>}
      {action.issue && <p role="alert">{action.issue}</p>}
      <footer>
        <Button disabled={action.busy || (!added.length && !removed.length) || (!!added.length && !option)}
          onClick={() => void action.run(save, close)}>
          {removed.length ? 'Confirmar cambios' : 'Guardar plataformas'}
        </Button>
        <Button variant="outline" disabled={action.busy} onClick={close}>Cancelar</Button>
      </footer>
    </div>
  )
}

export function ShelfPicker({ owner, boxes, close }: PickerProps) {
  const { games, reviews, options } = useShelfOptions(owner, boxes)
  const [bulk, setBulk] = useState(true)
  const [selected, select] = useState<number[]>([])
  const [editions, choose] = useState<string[]>([])
  const [filter, setFilter] = useState(true)
  const [hide, setHide] = useState(true)
  const action = useLibraryAction(owner)
  const platform = bulk ? editions[0] : undefined
  function matching(id?: string, onlyCompatible = filter, onlyNew = hide) {
    return options.filter(
      (o) =>
        !id || ((!onlyCompatible || compatible(o.game.platforms, id)) && (!onlyNew || !o.existing.has(id))),
    )
  }
  const available = matching(platform)
  const byId = new Map(available.map((o) => [o.game.id, o]))
  const game = !bulk && byId.get(selected[0]!)
  const ids = selected.filter((id) => byId.has(id))
  function filters(compatibleOnly: boolean, newOnly: boolean) {
    setFilter(compatibleOnly)
    setHide(newOnly)
    const kept = new Set(matching(platform, compatibleOnly, newOnly).map((o) => o.game.id))
    select(selected.filter((id) => kept.has(id)))
  }
  return (
    <div className={s.form + ' ' + s.addEditions}>
      <div className={s.row}>
        {[true, false].map((mode) => (
          <Button
            key={String(mode)}
            variant={mode === bulk ? 'primary' : 'outline'}
            aria-pressed={mode === bulk}
            onClick={() => {
              setBulk(mode)
              select([])
              choose([])
            }}
          >
            {mode ? 'Por plataforma' : 'Por juego'}
          </Button>
        ))}
      </div>
      <Read query={games} shape="grid">
        {() => (
          <Read query={reviews} shape="grid">
            {() => (
              <>
                {!options.length ? (
                  <p>Aquí puedes añadir los juegos que hayas terminado o platinado.</p>
                ) : (
                  <>
                    {bulk && (
                      <>
                        <label>
                          Plataforma
                          <select
                            value={platform ?? ''}
                            onChange={(e) => {
                              const next = e.target.value
                              choose(next ? [next] : [])
                              select(
                                matching(next)
                                  .filter((o) => o.suggested.has(next))
                                  .map((o) => o.game.id),
                              )
                            }}
                          >
                            <option value="">Elige una plataforma</option>
                            {platforms.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={filter}
                            onChange={(e) => filters(e.target.checked, hide)}
                          />{' '}
                          Solo juegos compatibles
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={hide}
                            onChange={(e) => filters(filter, e.target.checked)}
                          />{' '}
                          Ocultar ediciones que ya tengo
                        </label>
                      </>
                    )}
                    {(!bulk || platform) && (
                      <LibraryPicker
                        key={platform}
                        catalog={available.map((o) => o.game)}
                        selected={ids}
                        multiple={bulk}
                        hint={(id) => {
                          const option = byId.get(id)!
                          if (platform && option.existing.has(platform)) return 'Ya lo tienes'
                          return platform
                            ? option.suggested.has(platform)
                              ? 'Sugerido'
                              : ''
                            : [...option.suggested].join(', ')
                        }}
                        onChange={(next) => {
                          select(next)
                          if (!bulk) choose([...(byId.get(next[0]!)?.suggested ?? [])])
                        }}
                      />
                    )}
                    {game && (
                      <fieldset className={s.systems}>
                        <legend>{game.game.title}</legend>
                        {platforms
                          .slice()
                          .sort((a, b) => rank(b.id) - rank(a.id))
                          .map(({ id, label }) => (
                            <label key={id}>
                              <input
                                type="checkbox"
                                checked={game.existing.has(id) || editions.includes(id)}
                                disabled={game.existing.has(id)}
                                onChange={(e) =>
                                  choose(
                                    e.target.checked ? [...editions, id] : editions.filter((p) => p !== id),
                                  )
                                }
                              />
                              <PlatformLogo name={id} /> {label}
                              {game.existing.has(id)
                                ? ' · Ya lo tienes'
                                : game.suggested.has(id)
                                  ? ' · Sugerido'
                                  : compatible(game.game.platforms, id)
                                    ? ' · Compatible'
                                    : ''}
                            </label>
                          ))}
                      </fieldset>
                    )}
                  </>
                )}
              </>
            )}
          </Read>
        )}
      </Read>
      {action.issue && <p role="alert">{action.issue}</p>}
      <footer>
        {!!options.length && (
          <Button
            disabled={action.busy || !ids.length || !editions.length}
            onClick={() => void action.run(() => putBoxes(owner, ids, editions), close)}
          >
            Guardar estantería
          </Button>
        )}
        <Button variant="outline" disabled={action.busy} onClick={close}>
          Cerrar
        </Button>
      </footer>
    </div>
  )
  function rank(id: string) {
    return game && game.suggested.has(id) ? 2 : game && compatible(game.game.platforms, id) ? 1 : 0
  }
}
