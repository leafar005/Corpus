import { useEffect, useState } from 'react'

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
        <button type="button" className="startup-retry" onClick={() => window.location.reload()}>
          Reintentar
        </button>
      )}
    </main>
  )
}
