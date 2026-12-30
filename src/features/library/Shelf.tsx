import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { CoverLink } from '../../ui/CoverLink'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { useLiveReorder } from '../../ui/useLiveReorder'
import { useLongPress } from '../../ui/useLongPress'
import { catalogKey } from '../catalog/api'
import { parseGame, str, type Game } from '../catalog/model'
import type { Row } from '../catalog/model'
import { Read, useCatalogTab, useRead } from '../catalog/CatalogUI'
import { useAccount } from '../account/AccountLayout'
import { useLibraryAction } from './data'
import { changeBox, reorderShelf, shelf } from './collections'
import { moveItem } from './moveItem'
import { IconPencil } from '@tabler/icons-react'
import { PlatformLogo } from '../catalog/FilterChoices'
import { EditPlatforms, ShelfPicker } from './ShelfPicker'
import { caseSize, platforms } from './platforms'
import { platformId } from './shelfModel'
import s from './library.module.css'

function Platform({ initial }: { initial?: string }) {
  return (
    <label>
      Plataforma
      <select name="platform" defaultValue={initial || platforms[0]?.id}>
        {initial && !platforms.some((p) => p.id === initial) && <option>{initial}</option>}
        {platforms.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Shelf({ owner }: { owner: string }) {
  const mine = useAccount().user.id === owner
  const tab = useCatalogTab()
  const queryClient = useQueryClient()
  const boxes = useRead('shelf', [owner], (signal) => shelf(owner, signal))
  const [dialog, setDialog] = useState<Row | 'add'>()
  const [editing, setEditing] = useState<Game>()
  const press = useLongPress()
  const [remove, setRemove] = useState(false)
  const [covers, setCovers] = useState(false)
  const [search, setSearch] = useState('')
  const [platform, setPlatform] = useState('')
  const editions = useMemo(() => (boxes.data ?? []).flatMap((row) => {
    const game = parseGame(row.games)
    const raw = str(row.platform_name)
    return game ? [{ row, game, title: game.title.toLowerCase(), system: platformId(raw) ?? raw }] : []
  }), [boxes.data])
  const counts = useMemo(() => {
    const result = new Map<string, number>()
    for (const { system: id } of editions) {
      if (id) result.set(id, (result.get(id) ?? 0) + 1)
    }
    return result
  }, [editions])
  const systems = [...counts.keys()].sort()
  const selected = systems.includes(platform) ? platform : ''
  const needle = search.trim().toLowerCase()
  const visible = editions.filter(({system, title}) =>
    (!selected || system === selected) && title.includes(needle))
  const action = useLibraryAction(owner)
  const canReorder = Boolean(mine && !selected && !needle && visible.length > 1 && !action.busy)
  function moveEdition(from: number, to: number) {
    const fromItem = visible[from]
    const toItem = visible[to]
    const rawList = boxes.data ?? []
    if (!fromItem || !toItem || from === to || action.busy) return
    const rawFrom = rawList.findIndex(
      (r) => Number(r.game_id) === Number(fromItem.row.game_id) && str(r.platform_name) === str(fromItem.row.platform_name),
    )
    const rawTo = rawList.findIndex(
      (r) => Number(r.game_id) === Number(toItem.row.game_id) && str(r.platform_name) === str(toItem.row.platform_name),
    )
    if (rawFrom === -1 || rawTo === -1 || rawFrom === rawTo) return
    const snapshot = rawList
    queryClient.setQueryData<Row[]>(
      catalogKey('shelf', owner),
      moveItem(snapshot, rawFrom, rawTo).map((r, idx) => ({ ...r, sort_order: idx })),
    )
    void action.run(() => reorderShelf(owner, snapshot, rawFrom, rawTo))
  }
  const shelfReorder = useLiveReorder<HTMLDivElement>({
    mode: 'shelf',
    count: visible.length,
    enabled: canReorder,
    onMove: moveEdition,
  })
  const close = () => {
    setDialog(undefined)
    setEditing(undefined)
    setRemove(false)
  }
  return (
    <section className={s.group}>
      <h2>Estantería</h2>
      <div className={s.row}>
        <Button variant="outline" aria-pressed={covers} onClick={() => setCovers(!covers)}>
          {covers ? 'Ver lomos' : 'Ver carátulas'}
        </Button>
        {mine && <Button onClick={() => setDialog('add')}>Añadir juegos a la estantería</Button>}
      </div>
      {!!editions.length && (
        <div className={s.find}>
          <input type="search" aria-label="Buscar en estantería" placeholder="Buscar en estantería…"
            value={search} onChange={(event) => setSearch(event.target.value)} />
          <select aria-label="Filtrar ediciones" value={selected} onChange={(event) => setPlatform(event.target.value)}>
            <option value="">Todas las plataformas ({editions.length})</option>
            {systems.map((id) => <option key={id} value={id}>{platforms.find((p) => p.id === id)?.label ?? id} ({counts.get(id)})</option>)}
          </select>
        </div>
      )}
      <Read query={boxes} shape="strip">
        {() =>
          visible.length ? (
            <div
              ref={shelfReorder.boardRef}
              className={s.shelf}
              data-dragging={shelfReorder.dragging || undefined}
              data-reorderable={canReorder || undefined}
              onClickCapture={shelfReorder.onClickCapture}
            >
              {visible.map(({row, game: g, system}, i) => {
                const p = platforms.find((opt) => opt.id === system)
                const title = g.title + ' · ' + str(row.platform_name)
                const { width, height, spine, label } = caseSize(system)
                const imprint = g.publisher.name || g.developer.name
                const brand = (
                  <>
                    <PlatformLogo name={system} />
                    {p?.short ?? system}
                  </>
                )
                if (covers)
                  return (
                    <div
                      key={g.id + ':' + row.platform_name}
                      data-order={i}
                      data-dragging={shelfReorder.isDragged(i) || undefined}
                      className={s.box}
                      style={{
                        width: width * 1.14,
                        height: height * 1.14,
                        backgroundColor: p?.color ?? '#424242',
                        ...shelfReorder.itemStyle(i),
                      }}
                      {...shelfReorder.itemProps(i)}
                    >
                      {mine ? (
                        <button type="button" aria-label={title} onClick={() => setDialog(row)}>
                          {brand}
                          <IconPencil size={14} aria-hidden />
                        </button>
                      ) : <b>{brand}</b>}
                      <CoverLink
                        cover={g.cover}
                        to={tab + '/' + g.id}
                        title={g.title}
                        aria-label={g.title}
                        onKeyDown={(e) => canReorder && shelfReorder.onKeyReorder(i, e)}
                      >
                        {g.cover && <img src={g.cover} alt="" loading="lazy" />}
                        {imprint && <small>{imprint}</small>}
                        <span data-cover-title={g.cover ? '' : undefined}>{g.title}</span>
                      </CoverLink>
                    </div>
                  )
                return (
                  <div
                    key={g.id + ':' + row.platform_name}
                    data-order={i}
                    data-dragging={shelfReorder.isDragged(i) || undefined}
                    className={s.spine}
                    style={{
                      height: height * 1.48,
                      width: Math.max(26, spine * 1.9),
                      backgroundColor: p?.color ?? '#424242',
                      ...shelfReorder.itemStyle(i),
                    }}
                    {...shelfReorder.itemProps(i)}
                  >
                    <Link
                      to={tab + '/' + g.id}
                      aria-label={title}
                      title={title}
                      onKeyDown={(e) => canReorder && shelfReorder.onKeyReorder(i, e)}
                      {...(mine ? press(() => setEditing(g)) : {})}
                    >
                      <b><PlatformLogo name={system} />{label}</b>
                      <span>{g.title}</span>
                      {g.cover && <img src={g.cover} alt="" loading="lazy" />}
                    </Link>
                    {mine && (
                      <button type="button" aria-label={title} title="Editar edición" onClick={() => setDialog(row)}>
                        <IconPencil size={15} aria-hidden />
                      </button>
                    )}
                  </div>
                )
              })}
              {shelfReorder.placeholderStyle && (
                <div
                  aria-hidden="true"
                  data-drag-placeholder
                  className={s.shelfPlaceholder}
                  style={shelfReorder.placeholderStyle}
                />
              )}
            </div>
          ) : (
            <p>{editions.length ? 'No hay ediciones que coincidan con los filtros.' : 'La estantería está vacía.'}</p>
          )
        }
      </Read>
      {dialog === 'add' && (
        <Dialog title="Añadir juegos" onCancel={close}>
          <Read query={boxes}>{(list) => <ShelfPicker owner={owner} boxes={list} close={close} />}</Read>
        </Dialog>
      )}
      {editing && mine && (
        <Dialog title={editing.title} onCancel={close}>
          <EditPlatforms owner={owner} game={editing} boxes={boxes.data ?? []} close={close} />
        </Dialog>
      )}
      {dialog && dialog !== 'add' && mine && (
        <Dialog title={parseGame(dialog.games)?.title ?? 'Edición'} onCancel={close}>
          <form
            className={s.form}
            onSubmit={(event) => {
              event.preventDefault()
              const platform = String(new FormData(event.currentTarget).get('platform') ?? '')
              void action.run(
                () =>
                  changeBox(
                    owner,
                    Number(dialog.game_id),
                    str(dialog.platform_name),
                    remove ? null : platform,
                    boxes.data ?? [],
                  ),
                close,
              )
            }}
          >
            <Link to={tab + '/' + dialog.game_id}>Ver ficha</Link>
            {!remove && <Platform initial={str(dialog.platform_name)} />}

            <label>
              <input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} />{' '}
              Retirar esta edición
            </label>
            <Button type="submit" disabled={action.busy}>
              {remove ? 'Confirmar retirada' : 'Guardar estantería'}
            </Button>
            <Button variant="outline" disabled={action.busy} onClick={() => {
              const game = parseGame(dialog.games)
              if (!game) return
              close()
              setEditing(game)
            }}>Editar todas las plataformas</Button>
            {action.issue && <p role="alert">{action.issue}</p>}
            <Button variant="outline" onClick={close}>
              Cerrar
            </Button>
          </form>
        </Dialog>
      )}
    </section>
  )
}
