import { useState, type ClipboardEvent } from 'react'
import { IconClipboard } from '@tabler/icons-react'
import { Button } from './Primitives'

// Read the files synchronously from the user's paste event. A normal text
// paste (including a link to an image) must keep its native caret behavior.
function pastedPhotos(event: ClipboardEvent) {
  const { files, items } = event.clipboardData
  const photos = Array.from(files).filter(file => file.type.startsWith('image/'))
  if (!photos.length && items) {
    for (const item of Array.from(items)) {
      if (item.kind !== 'file' || !item.type.startsWith('image/')) continue
      const file = item.getAsFile()
      if (file) photos.push(file)
    }
  }
  if (photos.length) event.preventDefault()
  return photos
}

export function usePhotoPaste(attach: (photos: File[]) => void, disabled: boolean) {
  const [message, setMessage] = useState('')
  function onPaste(event: ClipboardEvent) {
    if (disabled) return
    const photos = pastedPhotos(event)
    if (photos.length) {
      setMessage('')
      attach(photos)
    }
  }

  // Some touch keyboards only offer Paste for text. Ask for clipboard
  // access exclusively when the user explicitly presses the photo button.
  async function read(button: HTMLButtonElement) {
    setMessage('')
    try {
      const items = await navigator.clipboard.read()
      const photos: File[] = []
      for (const item of items) {
        const type = item.types.find(t => t.startsWith('image/'))
        if (!type) continue
        const image = await item.getType(type)
        photos.push(new File([image], 'Captura ' + (photos.length + 1), { type }))
      }
      if (!button.isConnected || button.disabled) return
      if (photos.length) attach(photos)
      else setMessage('No hay fotos en el portapapeles.')
    } catch {
      if (button.isConnected && !button.disabled)
        setMessage('No se pudo acceder al portapapeles. Prueba a pegar en el texto o a elegir una foto.')
    }
  }
  const button = typeof navigator.clipboard?.read === 'function' && (
    <Button title="Pegar foto" aria-label="Pegar foto" variant="outline" disabled={disabled}
      onClick={event => void read(event.currentTarget)}>
      <IconClipboard size={19} aria-hidden />
    </Button>
  )
  return {
    onPaste,
    button,
    message: message && <small role="status">{message}</small>,
    clearMessage: message ? () => setMessage('') : undefined,
  }
}
