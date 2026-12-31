import type { ClipboardEvent } from 'react'

// Read the files synchronously from the user's paste event. A normal text
// paste (including a link to an image) must keep its native caret behavior.
function pastedPhotos(event: ClipboardEvent) {
  const { files, items } = event.clipboardData
  const photos = Array.from(files).filter((file) => file.type.startsWith('image/'))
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
  function onPaste(event: ClipboardEvent) {
    if (disabled) return
    const photos = pastedPhotos(event)
    if (photos.length) attach(photos)
  }
  return { onPaste }
}
