import { useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { IconDeviceGamepad2 } from '@tabler/icons-react'
import { Button, Section } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import s from '../../ui/components.module.css'

const dialogs = {
  confirmar: ['Guardar cambios', '¿Confirmar esta selección?', 'Guardar'],
  informacion: ['Sincronización', 'Ejemplo de un aviso informativo de Corpus.', 'Entendido'],
  destructivo: ['Eliminar selección', '¿Eliminar la selección de este ejemplo?', 'Eliminar'],
} as const
type DialogKey = keyof typeof dialogs

export function Feedback() {
  const [notice, setNotice] = useState('')
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const key = params.get('dialogo')
  const current = key && Object.hasOwn(dialogs, key) ? dialogs[key as DialogKey] : null
  const opener = useRef<HTMLButtonElement | null>(null)
  useLayoutEffect(() => {
    if (!current) opener.current?.focus({ preventScroll: true })
  }, [current])
  function close() {
    if (location.state?.fromFeedback) { void navigate(-1); return }
    const next = new URLSearchParams(params)
    next.delete('dialogo')
    setParams(next, { replace: true, preventScrollReset: true })
  }
  return <>
    <Section title="Avisos"><div className={s.row}>
      {['Información', 'Éxito', 'Error'].map(kind => <Button key={kind} variant="outline" onClick={() => setNotice(kind)}>{kind}</Button>)}
    </div><p role="status" className={notice ? s.notice : undefined}>{notice}</p></Section>
    <Section title="Diálogos"><div className={s.row}>{(Object.keys(dialogs) as DialogKey[]).map(id => (
      <Button key={id} variant={id === 'destructivo' ? 'danger' : 'secondary'} onClick={event => {
        opener.current = event.currentTarget
        const next = new URLSearchParams(params)
        next.set('dialogo', id)
        setParams(next, { state: { fromFeedback: true }, preventScrollReset: true })
      }}>{dialogs[id][0]}</Button>
    ))}</div></Section>
    <Section title="Carga"><p className={s.row}><span aria-hidden="true" className={s.spinner} />Cargando biblioteca…</p></Section>
    <Section title="Estado vacío"><div className={s.empty}>
      <IconDeviceGamepad2 aria-hidden="true" /><strong>Tu biblioteca está vacía</strong>
      <Link to="/design/botones">Ver acciones disponibles</Link>
    </div></Section>
    {current && <Dialog title={current[0]} onCancel={close}>
      <p>{current[1]}</p><div className={s.row}>
        <Button variant="outline" onClick={close}>Cerrar</Button>
        <Button variant={key === 'destructivo' ? 'danger' : 'primary'} onClick={() => {
          setNotice(current[0] + ' · confirmado')
          close()
        }}>{current[2]}</Button>
      </div>
    </Dialog>}
  </>
}
