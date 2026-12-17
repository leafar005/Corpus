import { IconEye, IconEyeOff, IconSettings } from '@tabler/icons-react'
import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { configured } from '../../data/backend'
import { IconDeviceGamepad2, IconLogin, IconUser, IconUsers } from '@tabler/icons-react'
import { Button } from '../../ui/Primitives'
import { useAccount } from './AccountLayout'
import { register, requestPassword, signIn, signOut, updateAccount } from './auth'
import styles from './account.module.css'
import manifest from '../../../package.json'
import { corpusTabs } from '../../app/navigation'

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
    <Link to="/ajustes">Ajustes</Link><Link to="/informacion">Acerca de Corpus</Link>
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
    {!user && sessionStorage.getItem('corpus.reauthenticate') && <p role="status">Tu sesión anterior ya no está disponible. Vuelve a iniciar sesión.</p>}
    <h2>{user ? 'Sesión iniciada' : 'Modo invitado'}</h2>
    {user ? <><p>{user.email}</p>{online.has(user.id) && <p>En línea</p>}<Link to="/cuenta/correo">Cambiar correo</Link>
      <Link to="/cuenta/contrasena">Cambiar contraseña</Link>
      <Button disabled={busy} onClick={() => void logout()}>{busy ? 'Cerrando sesión…' : 'Cerrar sesión'}</Button></> :
      <><p>Puedes personalizar Corpus en este dispositivo. Inicia sesión para sincronizar tus ajustes.</p>
        <Link to="/cuenta/entrar">Iniciar sesión</Link><Link to="/cuenta/registro">Crear cuenta</Link></>}
    {issue && <p role="alert">{issue}</p>}
  </section>
}
export function PrivateEntry() {
  const { pathname } = useLocation()
  const { user } = useAccount()
  if (user) return <Navigate replace to="/cuenta" />
  const tab = corpusTabs.find(tab => tab.path === pathname)
  const Icon = pathname === '/actividad' ? IconUsers : pathname === '/mis-juegos' ? IconDeviceGamepad2 : IconUser
  return <>{pathname === '/perfil' && <Link className={styles.settings} to="/ajustes"><IconSettings aria-hidden/> Ajustes</Link>}
  <section className={styles.empty}>
    <Icon size={64} stroke={1.5} aria-hidden />
    <h1>{tab?.label ?? 'Acceso a Corpus'}</h1>
    <p>Inicia sesión con tu cuenta de Corpus para acceder a esta sección.</p>
    <Link className={styles.login} to="/cuenta/entrar"><IconLogin size={19} aria-hidden />Iniciar sesión</Link>
    <Link to="/cuenta">Continuar como invitado</Link>
  </section></>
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
  const { user } = useAccount()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [issue, setIssue] = useState('')
  const signup = path === '/cuenta/registro'
  const login = path === '/cuenta/entrar'
  const reset = path === '/cuenta/contrasena'
  const emailChange = path === '/cuenta/correo'
  if ((reset || emailChange) && !user) return <Navigate replace to="/cuenta/entrar" />
  if ((login || signup) && user) return <Navigate replace to="/cuenta" />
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
    if (signup && !field('username').trim()) { setIssue('Introduce un nombre de usuario.'); return }
    if (reset && password !== field('confirm')) { setIssue('Las contraseñas no coinciden.'); return }
    setBusy(true)
    try {
      if (login) { await signIn(email, password); await navigate('/cuenta', { replace: true }) }
      else if (signup) {
        if (await register(email, password, field('username'))) await navigate('/cuenta', { replace: true })
        else setNotice('Revisa tu correo para confirmar el registro.')
      } else if (reset) { await updateAccount({ password }); setNotice('Contraseña actualizada.') }
      else if (emailChange) { await updateAccount({ email }); setNotice('Revisa el correo para confirmar el cambio.') }
      else { await requestPassword(email); setNotice('Revisa tu correo para continuar la recuperación en este navegador.') }
      form.reset()
    } catch (error) { setIssue(message(error)) } finally { setBusy(false) }
  }
  return <div className={styles.auth}><h1>{forms[path]}</h1><form className={styles.card} onSubmit={submit}>
    {signup && <label>Nombre de usuario<input name="username" autoComplete="username" required /></label>}
    {!reset && <label>Correo electrónico<input name="email" type="email" autoComplete={emailChange || signup ? 'email' : 'username'} required /></label>}
    {(signup || login || reset) && <Password login={login} reset={reset} />}
    {reset && <Password confirm />}
    {!configured && <p>Para conectar tu cuenta, configura las variables públicas de Supabase en .env.local.</p>}
    {issue && <p role="alert">{issue}</p>}{notice && <p role="status">{notice}</p>}
    <Button type="submit" disabled={busy || !configured}>{busy ? 'Enviando…' : forms[path]}</Button>
    {login && <><Link to="/cuenta/recuperar">He olvidado mi contraseña</Link><Link to="/cuenta/registro">Crear cuenta</Link></>}
    {(signup || path === '/cuenta/recuperar') && <Link to="/cuenta/entrar">Iniciar sesión</Link>}
    <Link to="/cuenta">{user ? 'Volver a mi cuenta' : 'Continuar como invitado'}</Link>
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
