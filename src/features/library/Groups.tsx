import { useQueryClient } from '@tanstack/react-query'
import { PageBar } from '../../ui/BackButton'
import { DragHandle } from '../../ui/DragHandle'
import gripStyles from '../../ui/dragHandle.module.css'
import { useLiveReorder } from '../../ui/useLiveReorder'
import { CoverMarks } from '../catalog/CoverMarks'
import { useCoverMarks } from '../catalog/useCoverMarks'
import {
  IconChevronDown,
  IconChevronRight,
  IconChevronUp,
  IconDots,
  IconEdit,
  IconGripVertical,
  IconNote,
  IconPlus,
  IconStack2,
  IconTrash,
  IconTrophy,
} from '@tabler/icons-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { CoverLink } from '../../ui/CoverLink'
import { getBackend } from '../../data/backend'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { useAccount } from '../account/AccountLayout'
import { catalogKey } from '../catalog/api'
import { Read, useCatalogTab, useRead } from '../catalog/CatalogUI'
import { parseGame, str } from '../catalog/model'
import { library, useLibraryAction } from './data'
import { changeGroupItem, groups, reorderGroups, reorderItems, storeGroup, updateGroupItemNote } from './collections'
import type { Group } from './collections'
import { moveItem } from './moveItem'
import { LibraryPicker } from './LibraryPicker'
import s from './library.module.css'

function OrderDialog({ owner, list, current, action, close }: {
  owner: string
  list: Group[]
  current?: Group
  action: ReturnType<typeof useLibraryAction>
  close: () => void
}) {
  // The dialog always uses the complete order, even while the mosaic is filtered.
  const rows = current
    ? current.items.map((row) => ({ id: str(row.id), name: parseGame(row.games)?.title || 'Juego ' + row.game_id }))
    : list
  function move(index: number, target: number) {
    if (!rows[target] || target === index) return
    void action.run(() => current
      ? reorderItems(owner, current, index, target - index)
      : reorderGroups(owner, list, index, target - index))
  }
  return (
    <Dialog title={current ? 'Reordenar juegos' : 'Reordenar colecciones'} onCancel={close}>
      <ol className={s.orderList}>
        {rows.map(({ id, name }, index) => (
          <li key={id} data-order={index}>
            <DragHandle label={name} index={index} disabled={action.busy} move={(target) => move(index, target)} />
            <span>{index + 1}. {name}</span>
            <Button variant="ghost" aria-label={'Subir ' + name} disabled={!index || action.busy}
              onClick={() => move(index, index - 1)}>
              <IconChevronUp aria-hidden size={18} />
            </Button>
            <Button variant="ghost" aria-label={'Bajar ' + name} disabled={index === rows.length - 1 || action.busy}
              onClick={() => move(index, index + 1)}>
              <IconChevronDown aria-hidden size={18} />
            </Button>
          </li>
        ))}
      </ol>
      {action.issue && <p role="alert">{action.issue}</p>}
      <Button onClick={close}>Cerrar</Button>
    </Dialog>
  )
}

export function Groups({ owner }: { owner: string }) {
  const mine = useAccount().user.id === owner
  const tab = useCatalogTab()
  const queryClient = useQueryClient()
  const query = useRead('groups', [owner], (signal) => groups(owner, signal))
  const [params, update] = useSearchParams()
  const allGroups = query.data ?? []
  const current = allGroups.find((group) => group.id === params.get('coleccion'))
  const { badges, types } = useCoverMarks(Boolean(current && mine))
  const [form, setForm] = useState<Group | null>()
  const [newId, setNewId] = useState('')
  const [selection, setSelection] = useState<number[]>()
  const [menu, setMenu] = useState<Group>()
  const [ordering, setOrdering] = useState(false)
  const [noteItem, setNoteItem] = useState<{ group: Group; itemId: string; title: string; note: string | null }>()
  const [confirm, setConfirm] = useState<{ group: Group; item?: string }>()
  const [groupSearch, setGroupSearch] = useState('')
  const groupNeedle = groupSearch.trim().toLowerCase()
  const [search, setSearch] = useState({ group: '', text: '' })
  const text = search.group === current?.id ? search.text : ''
  const needle = text.trim().toLowerCase()
  const action = useLibraryAction(owner)
  function moveGroup(list: Group[], from: number, to: number) {
    if (!list[from] || !list[to] || from === to || action.busy) return
    const snapshot = list
    queryClient.setQueryData<Group[]>(
      catalogKey('groups', owner),
      moveItem(snapshot, from, to).map((g, idx) => ({ ...g, order: idx })),
    )
    void action.run(() => reorderGroups(owner, snapshot, from, to - from))
  }
  function moveGroupItem(group: Group, from: number, to: number) {
    if (!group.items[from] || !group.items[to] || from === to || action.busy) return
    const snapshot = group
    queryClient.setQueryData<Group[]>(catalogKey('groups', owner), (prev) =>
      prev?.map((g) =>
        g.id !== snapshot.id
          ? g
          : { ...g, items: moveItem(g.items, from, to).map((item, idx) => ({ ...item, sort_order: idx })) },
      ),
    )
    void action.run(() => reorderItems(owner, snapshot, from, to - from))
  }
  const groupsReorder = useLiveReorder<HTMLOListElement>({
    mode: 'grid',
    count: allGroups.length,
    enabled: Boolean(mine && !current && !groupNeedle && allGroups.length > 1 && !action.busy),
    onMove: (from, to) => moveGroup(allGroups, from, to),
  })
  const itemsReorder = useLiveReorder<HTMLOListElement>({
    mode: 'grid',
    count: current?.items.length ?? 0,
    enabled: Boolean(mine && current && !needle && current.items.length > 1 && !action.busy),
    onMove: (from, to) => {
      if (current) moveGroupItem(current, from, to)
    },
  })
  const choices = useRead(
    'library',
    [owner],
    (signal) => library(owner, signal),
    mine && Boolean(current && selection),
  )
  const db = getBackend
  function select(id?: string) {
    const next = new URLSearchParams(params)
    if (id) next.set('coleccion', id)
    else next.delete('coleccion')
    update(next)
    setConfirm(undefined)
    setSelection(undefined)
    setSearch({ group: '', text: '' })
  }
  return (
    <section className={s.group}>
      {!current && <h2 className="srOnly">Colecciones</h2>}
      {action.issue && <p role="alert">{action.issue}</p>}
      <Read query={query} shape="offers">
        {(list) => {
          if (!current) {
            const matches = list.filter((g) => !groupNeedle ||
              g.name.toLowerCase().includes(groupNeedle) || g.description.toLowerCase().includes(groupNeedle))
            return (
              <>
                <div className={s.groupToolbar}>
                  {!!list.length && (
                    <input
                      type="search"
                      aria-label="Buscar colecciones"
                      placeholder="Buscar por nombre o descripción…"
                      value={groupSearch}
                      onChange={(event) => setGroupSearch(event.target.value)}
                    />
                  )}
                  {mine && list.length > 1 && (
                    <Button variant="outline" onClick={() => setOrdering(true)}>
                      Reordenar colecciones
                    </Button>
                  )}
                  {mine && (
                    <Button
                      onClick={() => {
                        setNewId(crypto.randomUUID())
                        setForm(null)
                      }}
                    >
                      <IconPlus size={18} aria-hidden />
                      Crear colección
                    </Button>
                  )}
                </div>
                {list.length === 0 && <p>Todavía no hay colecciones.</p>}
                {!!list.length && !matches.length && <p>No hay colecciones que coincidan con la búsqueda.</p>}
                <ol
                  ref={groupsReorder.boardRef}
                  className={s.collections + ' ' + s.mosaics}
                  data-dragging={groupsReorder.dragging || undefined}
                  onClickCapture={groupsReorder.onClickCapture}
                >
                  {matches.map((g, i) => {
                    const cover = parseGame(
                      (g.items.find((item) => item.game_id === g.cover) ?? g.items[0])?.games,
                    )
                    return (
                      <li
                        key={g.id}
                        data-order={i}
                        data-dragging={(!groupNeedle && groupsReorder.isDragged(i)) || undefined}
                        className={s.card}
                        style={!groupNeedle ? groupsReorder.itemStyle(i) : undefined}
                        {...(!groupNeedle ? groupsReorder.itemProps(i) : {})}
                      >
                        <div className={s.collage}>
                          <IconStack2 aria-hidden size={44} />
                          {[cover, ...g.items.map((item) => parseGame(item.games))]
                            .filter(
                              (game, index, all) =>
                                game?.cover && all.findIndex((other) => other?.id === game.id) === index,
                            )
                            .slice(0, 4)
                            .map(
                              (game) => game && <img key={game.id} src={game.cover} alt="" loading="lazy" />,
                            )}
                          {g.ranked && (
                            <span className={s.rankedTag} aria-hidden>
                              <IconTrophy size={13} /> Top
                            </span>
                          )}
                          <span className={s.countTag} aria-hidden>
                            {g.items.length} {g.items.length === 1 ? 'juego' : 'juegos'}
                          </span>
                        </div>
                        <button type="button" data-card-open onClick={() => select(g.id)}>
                          {g.name} <IconChevronRight size={19} aria-hidden />
                        </button>
                        {mine && (
                          <div className={s.groupOptions}>
                            <Button
                              variant="outline"
                              aria-haspopup="dialog"
                              aria-label={'Opciones de ' + g.name}
                              disabled={action.busy}
                              onClick={() => setMenu(g)}
                            >
                              <IconDots aria-hidden size={21} />
                            </Button>
                          </div>
                        )}
                        <p>{g.description}</p>
                        <small>
                          {g.ranked ? 'Lista clasificada · ' : ''}
                          {g.items.length} {g.items.length === 1 ? 'juego' : 'juegos'}
                        </small>
                        {mine && !groupNeedle && (
                          <div className={s.cardFooter}>
                            {list.length > 1 && (
                              <button
                                type="button"
                                data-drag-grip
                                className={gripStyles.grip}
                                aria-label={'Reordenar ' + g.name}
                                disabled={action.busy}
                                title="Arrastra o usa las flechas para reordenar"
                                {...groupsReorder.gripProps(i)}
                              >
                                <IconGripVertical size={19} aria-hidden />
                              </button>
                            )}
                            <Button
                              variant="ghost"
                              className={s.iconBtn}
                              aria-label={'Subir ' + g.name}
                              title={'Subir ' + g.name}
                              disabled={i === 0 || action.busy}
                              onClick={() => moveGroup(list, i, i - 1)}
                            >
                              <IconChevronUp aria-hidden size={18} />
                            </Button>
                            <Button
                              variant="ghost"
                              className={s.iconBtn}
                              aria-label={'Bajar ' + g.name}
                              title={'Bajar ' + g.name}
                              disabled={i === list.length - 1 || action.busy}
                              onClick={() => moveGroup(list, i, i + 1)}
                            >
                              <IconChevronDown aria-hidden size={18} />
                            </Button>
                          </div>
                        )}
                      </li>
                    )
                  })}
                  {!groupNeedle && groupsReorder.placeholderStyle && (
                    <li
                      aria-hidden="true"
                      data-drag-placeholder
                      className={s.dragPlaceholder}
                      style={groupsReorder.placeholderStyle}
                    />
                  )}
                </ol>
              </>
            )
          }
          const visible = current.items.flatMap((row, i) => {
            const game = parseGame(row.games)
            return !needle || game?.title.toLowerCase().includes(needle) ? [{row, i, game}] : []
          })
          return (
            <>
              <PageBar fallback="/mis-juegos?vista=colecciones" label="Colecciones" onClick={() => select()} caption={current.name} />
              <div className={s.detailTitle}>
                <h2 data-page-title>{current.name}</h2>
                <div className={s.detailBadges}>
                  <span>
                    {current.items.length} {current.items.length === 1 ? 'juego' : 'juegos'}
                  </span>
                  {current.ranked && (
                    <span className={s.rankedBadge}>
                      <IconTrophy size={14} aria-hidden />
                      Lista clasificada
                    </span>
                  )}
                </div>
                {current.description && <p>{current.description}</p>}
              </div>
              {mine && (
                <div className={s.detailActions}>
                  <Button onClick={() => setSelection([])}>
                    <IconPlus size={18} aria-hidden />
                    Añadir juego
                  </Button>
                  <Button variant="outline" aria-label="Editar colección" title="Editar colección" onClick={() => setForm(current)}>
                    <IconEdit size={17} aria-hidden />
                    <span>Editar colección</span>
                  </Button>
                  <Button
                    variant="ghost"
                    className={s.iconBtn}
                    aria-label="Eliminar colección"
                    title="Eliminar colección"
                    onClick={() => setConfirm({ group: current })}
                  >
                    <IconTrash size={18} aria-hidden />
                  </Button>
                </div>
              )}
              {mine && selection && (
                <Dialog title="Añadir juego" onCancel={() => setSelection(undefined)}>
                  <Read query={choices} shape="grid">
                    {(options) => (
                      <form
                        className={s.form}
                        onSubmit={(e) => {
                          e.preventDefault()
                          if (!selection.length) return
                          const base = 1 + Math.max(-1, ...current.items.map((item) => Number(item.sort_order)))
                          void action.run(
                            () =>
                              changeGroupItem(owner, current.id, () =>
                                db()
                                  .from('game_group_items')
                                  .upsert(
                                    selection.map((game_id, idx) => ({
                                      group_id: current.id,
                                      game_id,
                                      sort_order: base + idx,
                                    })),
                                    { onConflict: 'group_id,game_id', ignoreDuplicates: true },
                                  )
                                  .throwOnError(),
                              ),
                            () => setSelection(undefined),
                          )
                        }}
                      >
                        <LibraryPicker
                          multiple
                          catalog={options
                            .filter((row) => !current.items.some((item) => item.game_id === row.game_id))
                            .flatMap((row) => parseGame(row.games) ?? [])}
                          selected={selection}
                          onChange={setSelection}
                        />
                        {action.issue && <p role="alert">{action.issue}</p>}
                        <Button type="submit" disabled={action.busy || !selection.length}>
                          Añadir a la colección
                        </Button>
                        <Button variant="outline" onClick={() => setSelection(undefined)}>
                          Cancelar
                        </Button>
                      </form>
                    )}
                  </Read>
                </Dialog>
              )}
              {!!current.items.length && <div className={s.find}>
                <input type="search" aria-label="Buscar en la colección" placeholder="Buscar en la colección…"
                  value={text} onChange={(event) => setSearch({ group: current.id, text: event.target.value })} />
                {mine && current.items.length > 1 && (
                  <Button variant="outline" onClick={() => setOrdering(true)}>Reordenar juegos</Button>
                )}
              </div>}
              {!visible.length && <p>{needle ? 'No hay juegos que coincidan con la búsqueda.' : 'Colección vacía.'}</p>}
              <ol
                ref={itemsReorder.boardRef}
                className={s.collections + ' ' + s.collectionItems}
                data-dragging={itemsReorder.dragging || undefined}
                onClickCapture={itemsReorder.onClickCapture}
              >
                {visible.map(({row, i, game}) => {
                  const itemId = str(row.id)
                  const rank = (!needle ? itemsReorder.slotFor(i) : i) + 1
                  return (
                    <li
                      key={itemId}
                      data-order={i}
                      data-dragging={(!needle && itemsReorder.isDragged(i)) || undefined}
                      className={s.itemCard}
                      style={!needle ? itemsReorder.itemStyle(i) : undefined}
                      {...(!needle ? itemsReorder.itemProps(i) : {})}
                    >
                      <CoverLink
                        cover={game?.cover}
                        to={tab + '/' + row.game_id}
                        className={s.itemLink}
                        aria-label={(current.ranked ? rank + '. ' : '') + (game?.title || 'Ver juego')}
                      >
                        <span className={s.collectionGame}>
                          {game?.cover ? (
                            <img src={game.cover} loading="lazy" alt="" />
                          ) : (
                            <span className={s.collectionFallback} aria-hidden>
                              <IconStack2 size={28} />
                            </span>
                          )}
                          {current.ranked && (
                            <span className={s.rankBadge} data-rank={rank <= 3 ? rank : undefined} aria-hidden>
                              #{rank}
                            </span>
                          )}
                          {game && (
                            <CoverMarks
                              category={game.category}
                              badge={badges?.get(game.id)}
                              type={types?.get(game.id)}
                            />
                          )}
                        </span>
                        <strong className={s.itemTitle} data-cover-title={game?.cover ? '' : undefined}>
                          {current.ranked && rank + '. '}
                          {game?.title || 'Ver juego'}
                        </strong>
                      </CoverLink>
                      {str(row.note) && <p className={s.itemNote}>{str(row.note)}</p>}
                      {mine && (
                        <div className={s.itemTools}>
                          {!needle && current.items.length > 1 && (
                            <button
                              type="button"
                              data-drag-grip
                              className={gripStyles.grip}
                              aria-label={'Reordenar ' + (game?.title || 'juego')}
                              disabled={action.busy}
                              title="Arrastra o usa las flechas para reordenar"
                              {...itemsReorder.gripProps(i)}
                            >
                              <IconGripVertical size={19} aria-hidden />
                            </button>
                          )}
                          <Button
                            variant="ghost"
                            className={s.iconBtn}
                            aria-label="Subir"
                            title="Subir"
                            disabled={action.busy || !!needle || i === 0}
                            onClick={() => moveGroupItem(current, i, i - 1)}
                          >
                            <IconChevronUp size={17} aria-hidden />
                          </Button>
                          <Button
                            variant="ghost"
                            className={s.iconBtn}
                            aria-label="Bajar"
                            title="Bajar"
                            disabled={action.busy || !!needle || i === current.items.length - 1}
                            onClick={() => moveGroupItem(current, i, i + 1)}
                          >
                            <IconChevronDown size={17} aria-hidden />
                          </Button>
                          <Button
                            variant="ghost"
                            className={s.iconBtn}
                            aria-label={str(row.note) ? 'Editar nota' : 'Añadir nota'}
                            title={str(row.note) ? 'Editar nota' : 'Añadir nota'}
                            onClick={() =>
                              setNoteItem({
                                group: current,
                                itemId,
                                title: game?.title || 'Juego',
                                  note: typeof row.note === 'string' ? row.note : null,
                              })
                            }
                          >
                            <IconNote size={17} aria-hidden />
                          </Button>
                          <Button
                            variant="ghost"
                            className={s.iconBtn}
                            aria-label="Quitar juego"
                            title="Quitar juego"
                            onClick={() => setConfirm({ group: current, item: itemId })}
                          >
                            <IconTrash size={17} aria-hidden />
                          </Button>
                        </div>
                      )}
                    </li>
                  )
                })}
                {!needle && itemsReorder.placeholderStyle && (
                  <li
                    aria-hidden="true"
                    data-drag-placeholder
                    className={s.dragPlaceholder}
                    style={itemsReorder.placeholderStyle}
                  />
                )}
              </ol>
            </>
          )
        }}
      </Read>
      {mine && ordering && query.data && (
        <OrderDialog owner={owner} current={current} list={query.data} action={action} close={() => setOrdering(false)} />
      )}
      {mine && menu && (
        <Dialog title={menu.name} onCancel={() => setMenu(undefined)}>
          <div className={s.group}>
            <Button variant="outline" onClick={() => { setForm(menu); setMenu(undefined) }}>
              <IconEdit size={18} aria-hidden /> Editar colección
            </Button>
            <Button variant="danger" onClick={() => { setConfirm({ group: menu }); setMenu(undefined) }}>
              <IconTrash size={18} aria-hidden /> Eliminar colección
            </Button>
            <Button variant="outline" onClick={() => setMenu(undefined)}>Cancelar</Button>
          </div>
        </Dialog>
      )}
      {form !== undefined && (
        <Dialog title={form ? 'Editar colección' : 'Crear colección'} onCancel={() => setForm(undefined)}>
          <form
            className={s.form}
            onSubmit={(e) => {
              e.preventDefault()
              const fields = new FormData(e.currentTarget)
              void action.run(
                () =>
                  storeGroup(
                    owner,
                    form?.id ?? newId,
                    str(fields.get('name')),
                    str(fields.get('description')),
                    fields.has('ranked'),
                    Number(fields.get('cover')) || null,
                    Math.max(-1, ...(query.data ?? []).map((g) => g.order)) + 1,
                    form,
                  ),
                () => setForm(undefined),
              )
            }}
          >
            <label>
              Nombre de la colección
              <input required maxLength={100} name="name" defaultValue={form?.name} />
            </label>
            <label>
              Descripción
              <textarea name="description" defaultValue={form?.description} />
            </label>
            <label>
              <input type="checkbox" name="ranked" defaultChecked={form?.ranked} /> Lista clasificada
            </label>
            {form && (
              <label>
                Portada
                <select name="cover" defaultValue={form.cover ?? ''}>
                  <option value="">Primer juego</option>
                  {form.items.map((item) => (
                    <option key={str(item.id)} value={Number(item.game_id)}>
                      {parseGame(item.games)?.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {action.issue && <p role="alert">{action.issue}</p>}
            <Button type="submit" disabled={action.busy}>
              Guardar colección
            </Button>
            <Button variant="outline" onClick={() => setForm(undefined)}>
              Cancelar
            </Button>
          </form>
        </Dialog>
      )}
      {mine && noteItem && (
        <Dialog title={'Nota · ' + noteItem.title} onCancel={() => setNoteItem(undefined)}>
          <form
            className={s.form}
            onSubmit={(e) => {
              e.preventDefault()
              const note = str(new FormData(e.currentTarget).get('note'))
              void action.run(
                () => updateGroupItemNote(owner, noteItem.group.id, noteItem.itemId, noteItem.note, note),
                () => setNoteItem(undefined),
              )
            }}
          >
            <label>
              Nota en la colección
              <textarea name="note" maxLength={500} defaultValue={noteItem.note ?? ''} />
            </label>
            {action.issue && <p role="alert">{action.issue}</p>}
            <Button type="submit" disabled={action.busy}>
              Guardar nota
            </Button>
            <Button variant="outline" onClick={() => setNoteItem(undefined)}>
              Cancelar
            </Button>
          </form>
        </Dialog>
      )}
      {mine && confirm && (
        <Dialog
          title={confirm.item === undefined ? 'Eliminar colección' : 'Quitar juego de la colección'}
          onCancel={() => setConfirm(undefined)}
        >
          <p>{confirm.item === undefined
            ? '¿Eliminar «' + confirm.group.name + '»? Los juegos se conservarán en tu biblioteca.'
            : '¿Quitar este juego de «' + confirm.group.name + '»?'}</p>
          {action.issue && <p role="alert">{action.issue}</p>}
          <Button
            variant="danger"
            disabled={action.busy}
            onClick={() =>
              void action.run(
                async () => {
                  const { group, item } = confirm
                  if (item === undefined)
                    await db()
                      .from('game_groups')
                      .delete()
                      .eq('id', group.id)
                      .eq('user_id', owner)
                      .select('id').single().throwOnError()
                  else
                    await changeGroupItem(owner, group.id, () =>
                      db()
                        .from('game_group_items')
                        .delete()
                        .eq('id', item)
                        .eq('group_id', group.id)
                        .select('id').single().throwOnError(),
                    )
                },
                () => {
                  if (confirm.item === undefined && current) select()
                  setConfirm(undefined)
                },
              )
            }
          >
            Confirmar eliminación
          </Button>
          <Button variant="outline" onClick={() => setConfirm(undefined)}>
            Cancelar
          </Button>
        </Dialog>
      )}
    </section>
  )
}
