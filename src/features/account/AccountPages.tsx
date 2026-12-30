import { validUsername, usernameHint } from './username'
import { PageBar } from '../../ui/BackButton'
import { SettingsLink } from '../../ui/SettingsLink'
import { IconEye, IconEyeOff } from '@tabler/icons-react'
import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { configured } from '../../data/backend'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { useAccount } from './AccountLayout'
import { useSessionUser } from '../../app/SessionLayout'
import { register, requestPassword, signIn, signOut, updateAccount } from './auth'
import styles from './account.module.css'
import manifest from '../../../package.json'

const forms = {
  '/cuenta/entrar': 'Iniciar sesión', '/cuenta/registro': 'Crear cuenta',
  '/cuenta/recuperar': 'Recuperar contraseña', '/cuenta/contrasena': 'Cambiar contraseña',
  '/cuenta/correo': 'Cambiar correo',
} as const
type FormPath = keyof typeof forms

function message(error: unknown) {
  if (!(error instanceof Error)) return 'La solicitud no se pudo completar. Inténtalo de nuevo.'
  if (error.message.includes('Invalid login credentials')) return 'El correo o la contraseña son incorrectos.'
  if (error.message.includes('Email not confirmed')) return 'Confirma tu correo para iniciar sesión.'
  return error.message
}

export function AccountHome() {
  return <><h1>Mi cuenta</h1><AccountPanel /><div className={styles.links}>
    <SettingsLink to="/ajustes">Ajustes</SettingsLink><SettingsLink to="/informacion">Acerca de Corpus</SettingsLink>
  </div></>
}
export function AccountPanel() {
  const { user, online } = useAccount()
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  async function logout() {
    setBusy(true)
    try { await signOut() } catch (error) { setIssue(message(error)); setBusy(false) }
  }
  return <section className={styles.card}>
    <h2>Sesión iniciada</h2>
    <p>{user.email}</p>{online.has(user.id) && <p>En línea</p>}
    <Link to="/cuenta/correo">Cambiar correo</Link>
    <Link to="/cuenta/contrasena">Cambiar contraseña</Link>
    <Button disabled={busy} onClick={() => void logout()}>{busy ? 'Cerrando sesión…' : 'Cerrar sesión'}</Button>
    {user.email && <CloseAccount owner={user.id} email={user.email} />}
    {issue && <p role="alert">{issue}</p>}
  </section>
}

function CloseAccount({ owner, email }: { owner: string; email: string }) {
  const [open, setOpen] = useState(false)
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  const close = () => { if (!busy) { setIssue(''); setOpen(false) } }
  async function download() {
    setBusy(true)
    setIssue('')
    try { await (await import('./erasure')).exportDiary(owner) }
    catch { setIssue('No se pudo descargar el diario. Vuelve a intentarlo antes de eliminar la cuenta.') }
    finally { setBusy(false) }
  }
  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    if (busy || fields.get('confirmation') !== 'ELIMINAR') return
    form.reset()
    setBusy(true)
    setIssue('')
    try {
      await (await import('./erasure')).eraseAccount(owner, email, String(fields.get('password')))
    } catch (error) {
      setIssue(message(error))
      setBusy(false)
    }
  }
  return <>
    <Button variant="outline" onClick={() => setOpen(true)}>Eliminar mi cuenta</Button>
    {open && <Dialog title="¿Eliminar tu cuenta de Corpus?" onCancel={close}>
      <form className={styles.card} onSubmit={event => void confirm(event)}>
        <p>Se eliminarán tu perfil, tus juegos, tus reseñas, tus imágenes y tus amistades. Esta acción es irreversible.</p>
        <Button variant="outline" disabled={busy} onClick={() => void download()}>Descargar biblioteca y reseñas en JSON</Button>
        <p>La descarga no incluye los archivos de imagen.</p>
        <Password login />
        <label>Escribe ELIMINAR para confirmar
          <input required name="confirmation" pattern="ELIMINAR" autoComplete="off" />
        </label>
        {issue && <p role="alert">{issue}</p>}
        <Button disabled={busy} variant="outline" onClick={close}>Cancelar</Button>
        <Button disabled={busy} type="submit">Eliminar definitivamente</Button>
      </form>
    </Dialog>}
  </>
}

function Password({ login = false, reset = false, confirm = false }: { login?: boolean; reset?: boolean; confirm?: boolean }) {
  const [visible, setVisible] = useState(false)
  const id = useId()
  const label = confirm ? 'Confirmar contraseña' : reset ? 'Nueva contraseña' : 'Contraseña'
  const Icon = visible ? IconEyeOff : IconEye
  return <div className={styles.password}>
    <label htmlFor={id}>{label}</label>
    <div>
      <input id={id} name={confirm ? 'confirm' : 'password'} type={visible ? 'text' : 'password'}
        autoComplete={login ? 'current-password' : 'new-password'} minLength={login ? 1 : 8} required />
      <button type="button" aria-controls={id} onClick={() => setVisible(!visible)}
        aria-label={(visible ? 'Ocultar ' : 'Mostrar ') + (confirm ? 'confirmación de contraseña' : 'contraseña')}>
        <Icon size={20} aria-hidden />
      </button>
    </div>
  </div>
}

function Form({ path }: { path: FormPath }) {
  const user = useSessionUser()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [issue, setIssue] = useState('')
  const signup = path === '/cuenta/registro'
  const login = path === '/cuenta/entrar'
  const reset = path === '/cuenta/contrasena'
  const emailChange = path === '/cuenta/correo'
  if ((login || signup) && user) return <Navigate replace to="/inicio" />
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const field = (name: string) => String(data.get(name) ?? '')
    const email = field('email').trim()
    const password = field('password')
    setIssue('')
    setNotice('')
    if (signup && !validUsername(field('username'))) { setIssue(usernameHint); return }
    if (reset && password !== field('confirm')) { setIssue('Las contraseñas no coinciden.'); return }
    setBusy(true)
    try {
      if (login) await signIn(email, password)
      else if (signup) {
        const signedIn = await register(email, password, field('username').trim())
        if (!signedIn) setNotice('Revisa tu correo para confirmar el registro.')
      } else if (reset) { await updateAccount({ password }); setNotice('Contraseña actualizada.') }
      else if (emailChange) { await updateAccount({ email }); setNotice('Revisa el correo para confirmar el cambio.') }
      else { await requestPassword(email); setNotice('Revisa tu correo para continuar la recuperación en este navegador.') }
      form.reset()
    } catch (error) { setIssue(message(error)) } finally { setBusy(false) }
  }
  return <div className={styles.auth}>
    <PageBar to={user ? '/cuenta' : '/inicio'} label={user ? 'Volver a mi cuenta' : 'Volver al inicio'}>
      <h1>{forms[path]}</h1>
    </PageBar>
    <form className={styles.card} onSubmit={submit}>
    {login && sessionStorage.getItem('corpus.reauthenticate') && <p role="status">Tu sesión anterior ya no está disponible. Vuelve a iniciar sesión.</p>}
    {signup && <label>Nombre de usuario<input name="username" autoComplete="username" required /></label>}
    {!reset && <label>Correo electrónico<input name="email" type="email" autoComplete={emailChange || signup ? 'email' : 'username'} required /></label>}
    {(signup || login || reset) && <Password login={login} reset={reset} />}
    {reset && <Password confirm />}
    {!configured && <p>Para conectar tu cuenta, configura las variables públicas de Supabase en .env.local.</p>}
    {issue && <p role="alert">{issue}</p>}{notice && <p role="status">{notice}</p>}
    <Button type="submit" disabled={busy || !configured}>{busy ? 'Enviando…' : forms[path]}</Button>
    {login && <><Link to="/cuenta/recuperar">He olvidado mi contraseña</Link><Link to="/cuenta/registro">Crear cuenta</Link></>}
    {(signup || path === '/cuenta/recuperar') && <Link to="/cuenta/entrar">Iniciar sesión</Link>}
  </form></div>
}
export function AccountForm() {
  const { pathname } = useLocation()
  return <Form key={pathname} path={pathname as FormPath} />
}
export function InvalidLink() {
  return <><h1>Enlace no válido</h1><section className={styles.card}><p>El enlace puede haber caducado o haberse abierto en otro navegador.</p>
    <Link to="/cuenta/recuperar">Solicitar otro enlace</Link><Link to="/cuenta/entrar">Iniciar sesión</Link></section></>
}
export function Info() {
  return <><h1>Acerca de Corpus</h1><section className={styles.card}><h2>Corpus {manifest.version}</h2>
    <p>Tu biblioteca personal de videojuegos. Gestiona tus colecciones, descubre nuevos títulos y comparte reseñas con la comunidad.</p>
    <h2>Créditos</h2><p><a href="https://github.com/leafar005">leafar005</a> · Creador y desarrollador</p>
    <p><a href="https://github.com/coldrzz">coldrzz</a> · Desarrollador</p>
    <h2>Tecnologías</h2><p><a href="https://react.dev">React</a> · <a href="https://supabase.com">Supabase</a> · <a href="https://www.igdb.com/api">IGDB</a></p>
  </section></>
}
