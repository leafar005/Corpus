import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { SettingsLink } from '../ui/SettingsLink'
import { Capacitor } from '@capacitor/core'
import { Button } from '../ui/Primitives'
import { installation, promptInstall, activateUpdate } from './pwa'
import s from './install.module.css'

function useInstall() {
  const [info, setInfo] = useState(installation)
  useEffect(() => {
    const update = () => setInfo(installation())
    const mode = matchMedia('(display-mode: standalone)')
    window.addEventListener('corpus:install', update)
    mode.addEventListener('change', update)
    update()
    return () => {
      window.removeEventListener('corpus:install', update)
      mode.removeEventListener('change', update)
    }
  }, [])
  return info
}
export function Install() {
  const info = useInstall()
  if (Capacitor.isNativePlatform()) return null
  return (
    <section className={s.card}>
      <h2>{info.installed ? 'Corpus está instalada' : 'Instalar Corpus'}</h2>
      {info.installed ? (
        <p>Al volver a abrir la aplicación se comprobarán las actualizaciones.</p>
      ) : info.available ? (
        <Button onClick={() => void promptInstall()}>Instalar en este dispositivo</Button>
      ) : (
        <p>
          {info.apple
            ? 'En Safari, toca Compartir y elige «Añadir a pantalla de inicio». Abre Corpus desde su icono para activar los avisos.'
            : 'En el menú del navegador, elige «Instalar Corpus» o «Añadir a la pantalla de inicio» si está disponible.'}
        </p>
      )}
    </section>
  )
}

export function SystemNotice() {
  const { waiting } = useInstall()
  const { pathname } = useLocation()
  const [offline, setOffline] = useState(!navigator.onLine)
  const [failed, setFailed] = useState(false)
  const [later, setLater] = useState(false)
  const [deferred, setDeferred] = useState(false)
  useEffect(() => {
    const refresh = () => setOffline(!navigator.onLine)
    const error = () => setFailed(true)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    window.addEventListener('corpus:worker-error', error)
    return () => {
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      window.removeEventListener('corpus:worker-error', error)
    }
  }, [])
  // Offer activation only on a screen where a full reload cannot discard a draft.
  if (offline)
    return (
      <div role="status" className={s.notice}>
        Sin conexión. Los datos de tu cuenta se actualizarán al volver a conectarte.
      </div>
    )
  if (failed)
    return (
      <div role="status" className={s.notice}>
        El modo sin conexión no está disponible en este navegador.
      </div>
    )
  if (!waiting || (later && pathname !== '/ajustes')) return null
  const safe = ['/inicio', '/cuenta', '/ajustes', '/informacion'].includes(pathname)
  return (
    <div className={s.notice} role="status">
      <strong>Hay una actualización de Corpus.</strong>
      {safe ? (
        <Button
          onClick={() => {
            if (document.querySelector('dialog[open], [aria-busy="true"], form:focus-within')) setDeferred(true)
            else activateUpdate()
          }}
        >
          Actualizar ahora
        </Button>
      ) : (
        <span>
          Termina lo que estás haciendo y abre <SettingsLink to="/ajustes">Ajustes</SettingsLink> para actualizar.
        </span>
      )}
      {deferred && safe && <span>Cierra el editor antes de actualizar.</span>}
      {pathname !== '/ajustes' && (
        <Button variant="ghost" onClick={() => setLater(true)}>
          Más tarde
        </Button>
      )}
    </div>
  )
}
