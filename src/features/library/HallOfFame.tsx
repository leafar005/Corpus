import { FiveCovers } from './ProfileSkeleton'
import { IconStarFilled, IconPlus, IconTrophy, IconEdit } from '@tabler/icons-react'
import { useState } from 'react'
import { CoverLink } from '../../ui/CoverLink'
import { getBackend } from '../../data/backend'
import { useAccount } from '../account/AccountLayout'
import { Art, Read, useCatalogTab, useRead } from '../catalog/CatalogUI'
import { parseGame, rows } from '../catalog/model'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { card, library, useLibraryAction } from './data'
import { completed } from './profileModel'
import s from './library.module.css'
export function HallOfFame({ owner, editing = false }: { owner: string; editing?: boolean }) {
  const [search, setSearch] = useState('')
  const [slot, setSlot] = useState<number>()
  const mine = useAccount().user.id === owner
  const tab = useCatalogTab()
  const query = useRead('fame', [owner], async (signal) => {
    const { data } = await getBackend()
      .from('hall_of_fame')
      .select('pin_order,game_id,games(' + card + ')')
      .eq('user_id', owner)
      .order('pin_order')
      .abortSignal(signal)
      .throwOnError()
    return rows(data)
  })
  const lib = useRead('library', [owner], (signal) => library(owner, signal), slot !== undefined)
  const action = useLibraryAction(owner)
  return (
    <section className={s.group}>
      <h2 className={s.fameHeading}>Hall of Fame</h2>
      {editing && <p>Los puestos se guardan al instante, incluso si cancelas la edición del perfil.</p>}
      <Read query={query} pending={<FiveCovers />}>
        {(list) => (
          <div className={s.fame}>
            {[1, 2, 3, 4, 5].map((i) => {
              const row = list.find((r) => r.pin_order === i)
              const g = parseGame(row?.games)
              return (
                <div className={s.card} key={i}>
                  {i === 3 && <IconStarFilled className={s.place} aria-label="Favorito" role="img" />}
                  {g ? (
                    <CoverLink cover={g.cover} title={g.title} to={tab + '/' + g.id}>
                      <Art src={g.cover} />
                      <span data-cover-title={g.cover ? '' : undefined}>{g.title}</span>
                    </CoverLink>
                  ) : (
                    <span className={s.vacant}>
                      <IconTrophy size={32} stroke={1.4} aria-hidden />
                    </span>
                  )}
                  {mine && editing && (
                    <Button
                      variant="outline"
                      aria-label={'Editar puesto ' + i}
                      onClick={() => {
                        setSearch('')
                        setSlot(i)
                      }}
                    >
                      {g ? <IconEdit size={17} aria-hidden /> : <IconPlus size={17} aria-hidden />}
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Read>
      {slot && (
        <Dialog title={'Puesto ' + slot} onCancel={() => setSlot(undefined)}>
          <Read query={lib} shape="grid">
            {(list) => (
              <form
                className={s.form}
                onSubmit={(e) => {
                  e.preventDefault()
                  const game = Number(new FormData(e.currentTarget).get('game'))
                  void action.run(
                    async () => {
                      const table = getBackend().from('hall_of_fame')
                      if (game)
                        await table
                          .upsert(
                            { user_id: owner, pin_order: slot, game_id: game },
                            { onConflict: 'user_id,pin_order' },
                          )
                          .throwOnError()
                      else await table.delete().eq('user_id', owner).eq('pin_order', slot).select('pin_order').single().throwOnError()
                    },
                    () => setSlot(undefined),
                  )
                }}
              >
                <label>
                  Buscar por título
                  <input
                    type="search"
                    placeholder="Buscar juego por título…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.preventDefault()
                    }}
                  />
                </label>
                <label>
                  Juego terminado
                  <select
                    name="game"
                    defaultValue={Number(query.data?.find((r) => r.pin_order === slot)?.game_id) || ''}
                  >
                    <option value="">Dejar vacío</option>
                    {list
                      .filter((row) => completed(row.status))
                      .map((row) => parseGame(row.games))
                      .filter(
                        (g) =>
                          g?.title.toLowerCase().includes(search.trim().toLowerCase()) ||
                          g?.id === query.data?.find((r) => r.pin_order === slot)?.game_id,
                      )
                      .map(
                        (g) =>
                          g && (
                            <option key={g.id} value={g.id}>
                              {g.title}
                            </option>
                          ),
                      )}
                  </select>
                </label>
                {action.issue && <p role="alert">{action.issue}</p>}
                <Button type="submit" disabled={action.busy}>
                  Guardar puesto
                </Button>
                <Button variant="outline" onClick={() => setSlot(undefined)}>
                  Cancelar
                </Button>
              </form>
            )}
          </Read>
        </Dialog>
      )}
    </section>
  )
}
