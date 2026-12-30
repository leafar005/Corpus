import { MediaImage } from '../../ui/MediaImage'
import { validUsername, usernameHint } from '../account/username'
import { PageBar } from '../../ui/BackButton'
import { FavoritePlatforms } from './FavoritePlatforms'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { getBackend } from '../../data/backend'
import { Button } from '../../ui/Primitives'
import { IconCamera } from '@tabler/icons-react'
import { HallOfFame } from './HallOfFame'
import p from './profile.module.css'
import { names, str, httpUrl } from '../catalog/model'
import type { Row } from '../catalog/model'
import { assertOwner, useLibraryAction } from './data'
import { cleanAfterSave, removeImages, uploadImages } from './media'
import type { Bucket, Crop } from './media'
import { moveCrop } from './imageEncoding'
import s from './library.module.css'

type Selection = { file: File; crop: Crop }
function ImageField({
  label,
  current,
  ratio,
  choice,
  change,
}: {
  label: string
  current: string
  ratio: number
  choice?: Selection
  change: (v?: Selection) => void
}) {
  const [url, setUrl] = useState('')
  const drag = useRef<{ pointer: number; x: number; y: number; crop: Crop } | null>(null)
  useEffect(() => {
    drag.current = null
    if (!choice?.file) {
      setUrl('')
      return
    }
    const src = URL.createObjectURL(choice.file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [choice?.file])
  return (
    <fieldset className={p.photo} data-round={ratio === 1}>
      <legend className="srOnly">{label}</legend>
      <div className={p.camera}>
        {choice && url ? (
          <MediaImage
            alt={'Vista previa de ' + label}
            src={url}
            draggable={false}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0 || !e.currentTarget.naturalHeight) return
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, crop: choice.crop }
            }}
            onPointerMove={(e) => {
              const start = drag.current
              if (!start || start.pointer !== e.pointerId) return
              const image = e.currentTarget
              const crop = moveCrop(start.crop, image.naturalWidth / image.naturalHeight,
                image.clientWidth, e.clientX - start.x, e.clientY - start.y)
              change({ ...choice, crop })
            }}
            onLostPointerCapture={() => { drag.current = null }}
            style={{
              objectPosition: choice.crop.x * 100 + '% ' + choice.crop.y * 100 + '%',
              transform: 'scale(' + choice.crop.zoom + ')',
              transformOrigin: choice.crop.x * 100 + '% ' + choice.crop.y * 100 + '%',
            }}
          />
        ) : (
          current && <MediaImage alt="" src={current} />
        )}
        <label title={'Cambiar ' + label}>
          <IconCamera size={24} aria-hidden />
          <input
            aria-label={label}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) change({ file, crop: { ratio, x: 0.5, y: 0.5, zoom: 1 } })
            }}
          />
        </label>
      </div>
      {choice && (
        <div className={p.crop}>
          <small>Arrastra la imagen o usa los controles para ajustar el encuadre.</small>
          {(['x', 'y', 'zoom'] as const).map((field, i) => (
            <label key={field}>
              {['Posición horizontal', 'Posición vertical', 'Ampliación'][i]}
              <input
                type="range"
                min={field === 'zoom' ? 1 : 0}
                max={field === 'zoom' ? 3 : 1}
                step=".01"
                value={choice.crop[field]}
                onChange={(e) =>
                  change({ ...choice, crop: { ...choice.crop, [field]: Number(e.target.value) } })
                }
              />
            </label>
          ))}
          <Button variant="ghost" onClick={() => change()}>
            Deshacer imagen
          </Button>
        </div>
      )}
    </fieldset>
  )
}
export function ProfileEdit({ owner, profile: initial, close }: { owner: string; profile: Row; close: () => void }) {
  const [profile] = useState(initial)
  const action = useLibraryAction(owner)
  const [avatar, setAvatar] = useState<Selection>(),
    [banner, setBanner] = useState<Selection>()
  async function save(form: FormData) {
    const db = getBackend()
    const username = str(form.get('username'))
    if (username !== profile.username && !validUsername(username)) throw new Error(usernameHint)
    const images: { avatar_url?: string; banner_url?: string } = {}
    const fields = {
      username,
      display_name: str(form.get('display_name')),
      bio: str(form.get('bio')),
      platforms: [
        ...new Set(
          str(form.get('platforms'))
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean),
        ),
      ],
    }
    const updates = Object.fromEntries(Object.entries(fields).filter(([key, value]) =>
      key === 'platforms'
        ? JSON.stringify(value) !== JSON.stringify(names(profile.platforms))
        : value !== str(profile[key]),
    ))
    if (updates.display_name === '') updates.display_name = username
    let uncertain = false
    const uploaded: { bucket: Bucket; url: string; old: string }[] = []
    try {
      for (const [bucket, field, choice] of [
        ['avatars', 'avatar_url', avatar],
        ['banners', 'banner_url', banner],
      ] as const) {
        if (choice) {
          const [url] = await uploadImages(owner, bucket, [choice])
          if (!url) throw new Error('No se pudo subir la imagen.')
          uploaded.push({ bucket, url, old: str(profile[field]) })
          images[field] = url
        }
      }
      await assertOwner(owner)
      const changes = { ...updates, ...images }
      if (!Object.keys(changes).length) return
      let write = db.from('users').update(changes).eq('id', owner)
      for (const key of Object.keys(changes)) {
        const before = profile[key]
        write = before == null ? write.is(key, null) : write.eq(key, key === 'platforms' ? JSON.stringify(before) : String(before))
      }
      uncertain = true
      const result = await write.select('id').single()
      if (result.error) {
        uncertain = result.status === 0 || result.status >= 500 || result.status === 408
        throw result.error
      }
    } catch (error) {
      const saved = await db.from('users').select('username,display_name,bio,platforms,avatar_url,banner_url')
        .eq('id', owner).maybeSingle()
      if (saved.error || !saved.data) throw error
      const row: Row = saved.data
      for (const item of uploaded)
        if (!uncertain && !Object.values(row).includes(item.url)) await removeImages(owner, item.bucket, [item.url])
      if ((error as Row)?.code === '23505') throw new Error('El nombre de usuario ya está en uso.')
      if (uploaded.length < Number(!!avatar) + Number(!!banner) ||
        !Object.entries({ ...updates, ...images }).every(([k,v]) => JSON.stringify(row[k]) === JSON.stringify(v))) {
        if ((error as Row)?.code === 'PGRST116')
          throw new Error('Otra sesión ha cambiado este campo. Reabre el perfil antes de guardar.')
        throw error
      }
    }
    const outcomes = await Promise.all(uploaded.map((item) => cleanAfterSave(owner, item.bucket, [item.old])))
    return outcomes.find(Boolean)
  }
  return (
    <article className={p.edit} data-bleed>
      <PageBar label="Volver al perfil" onClick={close} />
      <h1>Editar perfil</h1>
      <ImageField
        label="Banner"
        current={httpUrl(profile.banner_url)}
        ratio={3}
        choice={banner}
        change={setBanner}
      />
      <ImageField
        label="Avatar"
        current={httpUrl(profile.avatar_url)}
        ratio={1}
        choice={avatar}
        change={setAvatar}
      />
      <HallOfFame owner={owner} editing />
      <form
        className={s.form}
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          void action.run(() => save(form), close)
        }}
      >
        <label>
          Nombre de usuario
          <input required name="username" defaultValue={str(profile.username)} />
        </label>
        <label>
          Nombre visible
          <input name="display_name" defaultValue={str(profile.display_name)} />
        </label>
        <Link to="/cuenta/correo">Cambiar correo</Link>
        <label>
          Biografía
          <textarea maxLength={150} name="bio" defaultValue={str(profile.bio)} />
        </label>
        <FavoritePlatforms initial={names(profile.platforms)} />
        {action.issue && <p role="alert">{action.issue}</p>}
        <Button type="submit" disabled={action.busy}>
          Guardar perfil
        </Button>
        <Button variant="outline" disabled={action.busy} onClick={close}>
          Cancelar
        </Button>
      </form>
    </article>
  )
}
