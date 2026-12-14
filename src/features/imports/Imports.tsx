import { android } from '../../platform/session'
import { Link } from 'react-router'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { PrivateEntry } from '../account/AccountPages'
import { useAccount } from '../account/AccountLayout'
import { Read } from '../catalog/CatalogUI'
import { useImport } from './useImport'
import { Preview } from './Preview'
import s from './imports.module.css'

export function Imports() {
  const { user } = useAccount()
  return user ? <Workspace key={user.id} owner={user.id} /> : <PrivateEntry />
}
function Workspace({ owner }: { owner: string }) {
  const {
    profile,
    meter,
    issue,
    retry,
    entries,
    result,
    hours,
    setHours,
    unlink,
    setUnlink,
    stopping,
    mode,
    heading,
    reset,
    start,
    fromFile,
    fromSteam,
    changeLink,
    submit,
    cancel,
  } = useImport(owner)
  return (
    <div className={s.page}>
      <Link to="/ajustes">Volver a ajustes</Link>
      <h1 tabIndex={-1} ref={heading}>
        Importar juegos
      </h1>
      {meter ? (
        <section className={s.panel}>
          <h2 role="status">
            {stopping ? 'Deteniendo…' : meter.message} · {meter.current}
            {!!meter.total && ' de ' + meter.total}
          </h2>
          <progress
            aria-label={meter.message}
            value={meter.total ? meter.current : undefined}
            max={meter.total || 1}
          />
          {mode === 'save' && <p>Al cancelar, el lote en curso puede terminar de guardarse.</p>}
          {mode !== 'link' && (
            <Button variant="outline" disabled={stopping} onClick={cancel}>
              Cancelar
            </Button>
          )}
        </section>
      ) : entries ? (
        <>
          {issue && <p role="alert">{issue}</p>}
          <Preview initial={entries} owner={owner} close={reset} save={submit} />
        </>
      ) : result ? (
        <section className={s.panel}>
          <h2>Importación terminada</h2>
          <p role="status">
            {result.added === 1 ? '1 reseña nueva' : result.added + ' reseñas nuevas'} ·{' '}
            {result.existing === 1 ? '1 juego ya registrado' : result.existing + ' juegos ya registrados'}
          </p>
          {!result.cleaned && (
            <p role="alert">Algunas partidas pueden aparecer en Actividad. No se pudo confirmar su retirada.</p>
          )}
          <Link to="/mis-juegos">Ver mis juegos</Link>
          <Button variant="outline" onClick={reset}>
            Otra importación
          </Button>
        </section>
      ) : (
        <>
          {issue && (
            <section className={s.panel}>
              <p role="alert">{issue}</p>
              {retry?.mode === 'steam' && (
                <p>
                  Steam puede completar el lote en curso. Al reintentar revisa la lista y vuelve a descargarla si
                  falta algún juego.
                </p>
              )}
              <div className={s.actions}>
                {retry && <Button onClick={() => void start(retry)}>Reintentar</Button>}
                <Button variant="ghost" onClick={reset}>
                  Cerrar
                </Button>
              </div>
            </section>
          )}
          <section className={s.panel}>
            <h2>Desde un archivo</h2>
            <p>CSV con una columna de título o una exportación de Stash en JSON o HAR. Máximo 25 MiB.</p>
            <p>
              El archivo se lee en tu dispositivo. Para buscar coincidencias se consultan los identificadores y
              títulos en IGDB. Podrás revisar la selección antes de guardar.
            </p>
            <details>
              <summary>Cómo preparar el archivo</summary>
              <p>
                En Stash, recorre la biblioteca y las reseñas hasta el final. Si exportas un HAR, incluye el
                contenido de las respuestas. El archivo puede contener datos privados. Guárdalo solo en tu
                dispositivo.
              </p>
              <p>
                Para un CSV, incluye una primera fila con nombres de columna. Puedes usar{' '}
                <code>juego,igdb_id,estado,nota,horas,reseña</code>. Solo el título es obligatorio. La nota puede ir
                sobre 10 o sobre 100.
              </p>
            </details>
            <label>
              Seleccionar archivo
              <input
                type="file"
                accept={android ? undefined : '.csv,.json,.har'}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (file) fromFile(file)
                }}
              />
            </label>
          </section>
          <section className={s.panel}>
            <h2>Desde Steam</h2>
            <Read query={profile}>
              {(person) =>
                person?.steam_id ? (
                  <div className={s.list}>
                    <p>
                      Cuenta vinculada · <strong>{person.steam_name || person.steam_id}</strong>
                    </p>
                    <label>
                      Tiempo mínimo · {hours.toLocaleString('es-ES')} h
                      <input
                        type="range"
                        min="0"
                        max="50"
                        step="0.5"
                        value={hours}
                        onChange={(e) => setHours(Number(e.target.value))}
                      />
                    </label>
                    <div className={s.actions}>
                      {[0, 1, 3, 5, 10].map((h) => (
                        <Button
                          variant="outline"
                          aria-pressed={hours === h}
                          size="small"
                          key={h}
                          onClick={() => setHours(h)}
                        >
                          {h ? h + ' h' : 'Todos'}
                        </Button>
                      ))}
                    </div>
                    <p>Si queda una descarga en curso, Steam la reanudará con su filtro original.</p>
                    <div className={s.actions}>
                      <Button onClick={fromSteam}>Consultar Steam</Button>
                      <Button variant="ghost" onClick={() => setUnlink(true)}>
                        Desvincular
                      </Button>
                    </div>
                  </div>
                ) : (
                  <form
                    className={s.list}
                    onSubmit={(event) => {
                      event.preventDefault()
                      changeLink(String(new FormData(event.currentTarget).get('steam')))
                    }}
                  >
                    <label>
                      URL de perfil o ID de Steam
                      <input
                        type="text"
                        name="steam"
                        maxLength={256}
                        required
                        pattern=".*\S.*"
                        autoCapitalize="off"
                        autoComplete="off"
                      />
                    </label>
                    <Button type="submit">Vincular Steam</Button>
                  </form>
                )
              }
            </Read>
          </section>
          {unlink && (
            <Dialog title="Desvincular Steam" onCancel={() => setUnlink(false)}>
              <p>Los juegos importados se conservarán en tu biblioteca.</p>
              <div className={s.actions}>
                <Button onClick={() => changeLink(null)}>Confirmar desvinculación</Button>
                <Button variant="outline" onClick={() => setUnlink(false)}>
                  Cancelar
                </Button>
              </div>
            </Dialog>
          )}
        </>
      )}
    </div>
  )
}
