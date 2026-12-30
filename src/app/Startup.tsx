import { useEffect, useState } from 'react'
import { activateUpdate, installation } from '../platform/pwa'

function retry() {
  // A stale worker would otherwise serve the same shell after each reload.
  if (installation().waiting) activateUpdate()
  else window.location.reload()
}

// A failed preload can also happen outside the router (e.g. opening a tool).
// Leave the current editor mounted and make the reload an explicit choice.
export function LoadNotice() {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const show = () => setFailed(true)
    window.addEventListener('corpus:load-error', show)
    return () => window.removeEventListener('corpus:load-error', show)
  }, [])
  if (!failed) return null
  return <aside role="alert" className="load-notice">
    <p>Faltan recursos de Corpus. Guarda tus cambios antes de recargar.</p>
    <button type="button" className="startup-retry" onClick={retry}>Recargar</button>
    <button type="button" className="startup-retry" onClick={() => setFailed(false)}>Más tarde</button>
  </aside>
}

// Keep the initial layout in index.html while the router loads and the session is restored.
export function Startup({ session, failed }: { session?: boolean; failed?: boolean }) {
  const [showRetry, setShowRetry] = useState(false)
  useEffect(() => {
    if (failed) return
    const timer = setTimeout(() => setShowRetry(true), 12000)
    return () => clearTimeout(timer)
  }, [failed])
  return (
    <main id="contenido" tabIndex={-1} className="startup">
      <span className="wordmark" role="img" aria-label="Corpus" />
      {failed ? (
        <div role="alert">
          <h1>No se pudo cargar la pantalla</h1>
          <p>Comprueba la conexión e inténtalo de nuevo.</p>
        </div>
      ) : (
        <p role="status">{session ? 'Cargando la sesión…' : 'Cargando Corpus…'}</p>
      )}
      {(failed || showRetry) && (
        <button type="button" className="startup-retry" onClick={retry}>
          Reintentar
        </button>
      )}
    </main>
  )
}
