import { IconPhoto, IconSend, IconDeviceGamepad2 } from '@tabler/icons-react'
import { usePhotoPaste } from '../../ui/PhotoPaste'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Button } from '../../ui/Primitives'
import { Dialog } from '../../ui/Dialog'
import { Read, useRead } from '../catalog/CatalogUI'
import { games, type Game } from '../catalog/model'
import { catalogFilters, listQuery } from '../catalog/queries'
import { igdb } from '../catalog/api'
import { createPublisher, type Target } from './interactions'
import { commentText, maxCommentLength } from './model'
import { useAction } from './sync'
import s from './social.module.css'

function Attachment({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    if (image.current) image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <img ref={image} alt="Vista previa de la foto" className={s.attachment} />
}
function GamePicker({
  suggested,
  select,
  close,
}: {
  suggested?: Game[]
  select: (game: Game) => void
  close: () => void
}) {
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const result = useRead(
    'quote',
    [query],
    async (signal) => games(await igdb(listQuery(catalogFilters(new URLSearchParams({ q: query })), 0), signal)),
    !!query,
  )
  return (
    <Dialog title="Citar un juego" onCancel={close}>
      <form
        className={s.row + ' ' + s.find}
        onSubmit={(e) => {
          e.preventDefault()
          setQuery(input.trim())
        }}
      >
        <label>
          Nombre del juego
          <input
            type="search"
            placeholder="Título del juego…"
            maxLength={120}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
        <Button type="submit" disabled={!input.trim()}>
          Buscar
        </Button>
      </form>
      {!query && !!suggested?.length && (
        <div className={s.stack}>
          <small>Juegos de esta publicación</small>
          {suggested.map((game) => (
            <Button variant="outline" key={game.id} onClick={() => select(game)}>
              {game.title}
            </Button>
          ))}
        </div>
      )}
      {query && (
        <Read query={result}>
          {(list) => (
            <div className={s.stack}>
              {!list.length && <p>No hay resultados.</p>}
              {list.map((game) => (
                <Button variant="outline" key={game.id} onClick={() => select(game)}>
                  {game.title}
                </Button>
              ))}
            </div>
          )}
        </Read>
      )}
      <Button variant="ghost" onClick={close}>
        Cancelar
      </Button>
    </Dialog>
  )
}
export type Reply = { id: string; username: string }
export function Composer({
  owner,
  target,
  reply,
  suggested,
  cancel,
  input,
}: {
  owner: string
  target: Target
  reply?: Reply
  suggested?: Game[]
  cancel: () => void
  input: RefObject<HTMLTextAreaElement | null>
}) {
  const { busy, run, error } = useAction(owner, 'threads')
  const [publish] = useState(createPublisher)
  const [photo, setPhoto] = useState<File | null>(null)
  const paste = usePhotoPaste(photos => setPhoto(photos[0]!), busy)
  const [game, setGame] = useState<Game | null>(null)
  const [picker, setPicker] = useState(false)
  const [text, setText] = useState('')
  const { message, remaining } = commentText(text, reply?.username)
  const disabled = busy || remaining < 0 || (!text.trim() && !game && !photo)
  useLayoutEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = Math.min(Math.max(el.scrollHeight, 38), 180) + 'px'
  }, [text, input])
  return (
    <>
      <form
        className={s.stack + ' ' + s.composer}
        onPaste={paste.onPaste}
        onChange={paste.clearMessage}
        onSubmit={(e) => {
          e.preventDefault()
          if (disabled) return
          void run(
            () => publish(owner, target, message, reply?.id ?? null, game, photo),
            () => {
              setText('')
              setGame(null)
              setPhoto(null)
              paste.clearMessage?.()
              cancel()
            },
          )
        }}
      >
        {reply && (
          <div className={s.row}>
            <strong>Respondiendo a {reply.username ? '@' + reply.username : 'un comentario'}</strong>
            <Button variant="ghost" onClick={cancel}>
              Cancelar respuesta
            </Button>
          </div>
        )}
        <label>
          <span className="srOnly">Comentario</span>
          <textarea
            ref={input}
            rows={1}
            aria-invalid={remaining < 0}
            disabled={busy}
            placeholder="Escribe un comentario…"
            value={text}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229 ||
                  !matchMedia('(min-width: 800px)').matches) return
              e.preventDefault()
              if (!e.repeat && !disabled) e.currentTarget.form?.requestSubmit()
            }}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {remaining < 0 ? (
          <p role="alert">Sobran {-remaining} caracteres. El límite es {maxCommentLength}{reply?.username ? ' contando la mención' : ''}.</p>
        ) : remaining <= 50 && <small>Quedan {remaining} caracteres.</small>}
        {game && (
          <div className={s.row}>
            {game.cover && <img className={s.attachment} src={game.cover} alt="" />}
            {game.title}
            <Button variant="ghost" onClick={() => setGame(null)}>
              Quitar juego
            </Button>
          </div>
        )}
        {photo && (
          <div className={s.row}>
            <Attachment file={photo} />
            {photo.name}
            <Button variant="ghost" onClick={() => setPhoto(null)}>
              Quitar foto
            </Button>
          </div>
        )}
        <div className={s.row + ' ' + s.tools}>
          <Button
            disabled={busy}
            variant="outline"
            title="Citar juego"
            aria-label="Citar juego"
            onClick={() => setPicker(true)}
          >
            <IconDeviceGamepad2 size={18} aria-hidden /> <span>Citar juego</span>
          </Button>
          <label className={s.file} title="Adjuntar foto o pegarla en el comentario">
            <IconPhoto size={18} aria-hidden /> <span>Adjuntar foto</span>
            <input
              type="file"
              aria-label="Adjuntar foto"
              disabled={busy}
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                setPhoto(e.target.files?.[0] ?? null)
                e.target.value = ''
              }}
            />
          </label>
          {paste.button}
          <Button type="submit" disabled={disabled}>
            <IconSend size={17} aria-hidden />
            {busy ? 'Publicando…' : 'Publicar'}
          </Button>
        </div>
        {paste.message}
        {error && <p role="alert">{error}</p>}
      </form>
      {picker && (
        <GamePicker
          suggested={suggested}
          close={() => setPicker(false)}
          select={(g) => {
            setGame(g)
            setPicker(false)
          }}
        />
      )}
    </>
  )
}
