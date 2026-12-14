import { useEffect, useState } from 'react'
import { Button } from '../ui/Primitives'
import { availability, enable, disable, deviceToken, testPush } from './push'
import s from './install.module.css'

export function PushSettings({ owner }: { owner: string }) {
  const [active, setActive] = useState(!!deviceToken(owner))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [issue, setIssue] = useState('')
  const [support, setSupport] = useState(availability)
  useEffect(() => {
    const update = () => {
      setActive(!!deviceToken(owner))
      setSupport(availability())
    }
    const error = () =>
      setIssue('No se ha podido renovar la suscripción. Comprueba los permisos y vuelve a activarla.')
    window.addEventListener('storage', update)
    window.addEventListener('focus', update)
    window.addEventListener('corpus:push', update)
    window.addEventListener('corpus:push-error', error)
    return () => {
      window.removeEventListener('storage', update)
      window.removeEventListener('focus', update)
      window.removeEventListener('corpus:push', update)
      window.removeEventListener('corpus:push-error', error)
    }
  }, [owner])
  async function perform(action: typeof enable | typeof testPush) {
    setBusy(true)
    setIssue('')
    setMessage('')
    try {
      const result = await action(owner)
      if (result === 'local') setMessage('Solo se ha mostrado una prueba local. Falta verificar el envío remoto.')
      else if (result === 'remote') setMessage('Prueba enviada a este dispositivo.')
      else setMessage(action === enable ? 'Avisos activados.' : 'Avisos desactivados.')
    } catch {
      setIssue('No se pudo completar la operación. Revisa la conexión y los permisos del sistema.')
    } finally {
      setActive(!!deviceToken(owner))
      setBusy(false)
      setSupport(availability())
    }
  }
  return (
    <section className={s.card}>
      <h2>Avisos en este dispositivo</h2>
      {support === 'install' && (
        <p>
          En Safari, toca Compartir y «Añadir a pantalla de inicio». Abre Corpus desde su icono para activar los
          avisos.
        </p>
      )}
      {support === 'unsupported' && (
        <p>Este navegador no admite avisos del sistema. La bandeja sigue disponible.</p>
      )}
      {support === 'unconfigured' && (
        <p>Los avisos del sistema están disponibles en una compilación con mensajería configurada.</p>
      )}
      {support === 'denied' && (
        <p>Permiso denegado. Puedes cambiarlo en los ajustes de notificaciones del navegador o del dispositivo.</p>
      )}
      {support === 'ready' && !active && (
        <Button disabled={busy} onClick={() => void perform(enable)}>
          Activar avisos del sistema
        </Button>
      )}
      {active && (
        <>
          {support === 'ready' && (
            <Button disabled={busy} onClick={() => void perform(testPush)}>
              Enviar prueba a este dispositivo
            </Button>
          )}
          <Button variant="outline" disabled={busy} onClick={() => void perform(disable)}>
            Desactivar avisos del sistema
          </Button>
        </>
      )}
      {message && <p role="status">{message}</p>}
      {issue && <p role="alert">{issue}</p>}
    </section>
  )
}
