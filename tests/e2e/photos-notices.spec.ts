import { randomUUID } from 'node:crypto'
import type { Locator } from '@playwright/test'
import { expect, test } from './browser'
import { libraryFixture } from '../fixtures/library'
import { socialFixture, current, review, now } from '../fixtures/social'
import { first, second } from '../fixtures/supabase'

// Use a real image file without touching the system clipboard.
async function paste(target: Locator, count: number) {
  return target.evaluate(async (element, total) => {
    const clipboard = new DataTransfer()
    const blob = await (await fetch('/icons/Icon-192.png')).blob()
    for (let i = 0; i < total; i++) clipboard.items.add(new File([blob], i + '.png', { type: 'image/png' }))
    clipboard.setData('text/plain', 'Texto del portapapeles')
    const event = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', { value: clipboard })
    element.dispatchEvent(event)
    return event.defaultPrevented
  }, count)
}

test('pegar una foto en un comentario conserva el texto y solo sube al publicar', async ({ context, page }) => {
  const state = await socialFixture(context)
  await page.goto('/actividad/post/' + current)
  const field = page.getByRole('textbox', { name: 'Comentario', exact: true })
  await field.fill('Una captura')
  expect(await paste(field, 0)).toBe(false)
  expect(await paste(field, 2)).toBe(true)
  await expect(page.getByAltText('Vista previa de la foto')).toHaveCount(1)
  await expect(field).toHaveValue('Una captura')
  await page.getByRole('button', { name: 'Quitar foto' }).click()
  await expect(page.getByAltText('Vista previa de la foto')).toHaveCount(0)
  await paste(field, 1)
  expect(state.objects.size).toBe(0)
  await page.getByRole('button', { name: 'Publicar', exact: true }).click()
  await expect(page.getByAltText('Foto del comentario')).toBeVisible()
  expect(state.objects.size).toBe(1)
  expect(state.tables.review_comments!.at(-1)?.content).toBe('Una captura')
})

test('el botón Pegar foto solicita la imagen al pulsar y tolera un portapapeles sin fotos', async ({ context, page }) => {
  await socialFixture(context)
  await page.addInitScript(() => {
    let reads = 0
    Object.defineProperty(navigator, 'clipboard', { value: {
      read: async () => ++reads === 1 ? [] : [{
        types: ['image/png'],
        getType: async () => (await fetch('/icons/Icon-192.png')).blob(),
      }],
    } })
  })
  await page.goto('/actividad/post/' + current)
  const pasteButton = page.getByRole('button', { name: 'Pegar foto' })
  await pasteButton.click()
  await expect(page.getByText('No hay fotos en el portapapeles.')).toBeVisible()
  await pasteButton.click()
  await expect(page.getByAltText('Vista previa de la foto')).toBeVisible()
  await expect(page.getByText('No hay fotos en el portapapeles.')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Publicar', exact: true })).toBeEnabled()
})

test('una reseña combina fotos pegadas y elegidas hasta cuatro, también al editar', async ({ context, page }) => {
  const state = await libraryFixture(context)
  await page.goto('/mis-juegos/41')
  const manage = page.getByRole('button', { name: /Registrar o editar partida/ })
  await manage.click()
  await page.getByRole('button', { name: 'Nueva reseña' }).click()
  const dialog = page.getByRole('dialog')
  const field = dialog.getByRole('textbox', { name: 'Comentario', exact: true })
  await field.fill('Mi partida')
  await dialog.getByLabel('Añadir fotos').setInputFiles('public/icons/Icon-192.png')
  expect(await paste(field, 2)).toBe(true)
  await expect(dialog.getByRole('button', { name: /Quitar foto/ })).toHaveCount(3)
  await expect(field).toHaveValue('Mi partida')
  await dialog.getByRole('button', { name: 'Guardar reseña' }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.objects.size).toBe(3)
  await manage.click()
  await page.getByRole('button', { name: 'Editar reseña' }).click()
  await paste(field, 3)
  await expect(dialog.getByRole('button', { name: /Quitar foto/ })).toHaveCount(4)
  await expect(dialog.getByText('Máximo 4 fotos por reseña')).toBeVisible()
  await dialog.getByRole('button', { name: 'Guardar reseña' }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.tables.reviews![0]!.image_urls).toHaveLength(4)
})

test('los avisos muestran carátula, título, extracto y hora incluso con metadatos antiguos', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  const cover = 'https://images.igdb.com/cover.jpg'
  tables.games!.find(g => g.igdb_id === 41)!.cover_url = cover
  tables.notifications![0]!.metadata = {}
  tables.notifications!.push({
    id: randomUUID(), recipient_id: first, actor_id: second, type: 'comment', review_id: review,
    metadata: { game_cover_url: cover, game_title: 'Una aventura', comment_snippet: '¡Qué final!' }, created_at: now,
  })
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/actividad/notificaciones')
  const notice = page.getByRole('article').filter({ hasText: 'Una aventura' })
  await expect(notice).toContainText('Luis')
  await expect(notice).toContainText('¡Qué final!')
  await expect(notice.locator('time')).toBeVisible()
  await expect(notice.locator('img')).toHaveAttribute('src', cover)
  const group = page.getByRole('article').filter({ hasText: 'Hilo del grupo' })
  await expect(group).toContainText('2 juegos')
  await expect(group.locator('img')).toHaveAttribute('src', cover)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})
