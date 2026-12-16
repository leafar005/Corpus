import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { getBackend } from '../../data/backend'
import { Button } from '../../ui/Primitives'
import { IconCamera, IconArrowLeft } from '@tabler/icons-react'
import { HallOfFame } from './HallOfFame'
import p from './profile.module.css'
import { names, str, httpUrl } from '../catalog/model'
import type { Row } from '../catalog/model'
import { assertOwner, useLibraryAction } from './data'
import { cleanAfterSave, removeImages, uploadImages } from './media'
import type { Bucket, Crop } from './media'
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
  useEffect(() => {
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
      <label className={p.camera} title={'Cambiar ' + label}>
        {choice && url ? (
          <img
            alt={'Vista previa de ' + label}
            src={url}
            style={{
              objectPosition: choice.crop.x * 100 + '% ' + choice.crop.y * 100 + '%',
              transform: 'scale(' + choice.crop.zoom + ')',
              transformOrigin: choice.crop.x * 100 + '% ' + choice.crop.y * 100 + '%',
            }}
          />
        ) : (
          current && <img alt="" src={current} />
        )}
        <IconCamera size={24} aria-hidden />
        <input
          aria-label={label}
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            change(file ? { file, crop: { ratio, x: 0.5, y: 0.5, zoom: 1 } } : undefined)
          }}
        />
      </label>
      {choice && (
        <div className={p.crop}>
          {(['x', 'y', 'zoom'] as const).map((field, i) => (
            <label key={field}>
              {['Posición horizontal', 'Posición vertical', 'Ampliación'][i]}
              <input
                type="range"
                min={field === 'zoom' ? 1 : 0}
                max={field === 'zoom' ? 3 : 1}
                step=".01"
                value={choice.crop[field]}
                onChange={(e) => change({ ...choice, crop: { ...choice.crop, [field]: Number(e.target.value) } })}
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
export function ProfileEdit({ owner, profile, close }: { owner: string; profile: Row; close: () => void }) {
  const action = useLibraryAction(owner)
  const [avatar, setAvatar] = useState<Selection>(),
    [banner, setBanner] = useState<Selection>()
  async function save(form: FormData) {
    const db = getBackend()
    const username = str(form.get('username'))
    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username))
      throw new Error('Usa de 3 a 30 letras, números, puntos, guiones o guiones bajos.')
    const images: { avatar_url?: string; banner_url?: string } = {}
    const updates = {
      username,
      display_name: str(form.get('display_name')) || username,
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
      await db
        .from('users')
        .update({ ...updates, ...images })
        .eq('id', owner)
        .select('id')
        .single()
        .throwOnError()
    } catch (error) {
      // Si se perdió la respuesta, una foto que ya aparece en el perfil sigue en uso.
      if (uploaded.length) {
        const saved = await db.from('users').select('avatar_url,banner_url').eq('id', owner).maybeSingle()
        if (!saved.error)
          for (const item of uploaded)
            if (!Object.values(saved.data ?? {}).includes(item.url))
              await removeImages(owner, item.bucket, [item.url])
      }
      if ((error as Row)?.code === '23505') throw new Error('El nombre de usuario ya está en uso.')
      throw error
    }
    const outcomes = await Promise.all(uploaded.map((item) => cleanAfterSave(owner, item.bucket, [item.old])))
    return outcomes.find(Boolean)
  }
  return (
    <article className={p.edit} data-bleed>
      <header>
        <Button variant="ghost" aria-label="Volver al perfil" onClick={close}>
          <IconArrowLeft size={22} aria-hidden />
        </Button>
        <h1>Editar perfil</h1>
      </header>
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
        <label>
          Plataformas (separadas por comas)
          <input name="platforms" defaultValue={names(profile.platforms).join(', ')} />
        </label>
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
