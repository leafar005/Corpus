import { expect, test } from './browser'
import { review, socialFixture } from '../fixtures/social'

test('Intro distingue escritorio, salto de línea y composición de texto al comentar', async ({ context, page }) => {
  await socialFixture(context)
  await page.goto('/actividad/resena/' + review)
  const field = page.getByRole('textbox', { name: 'Comentario', exact: true })
  // El límite del servidor cuenta caracteres Unicode. maxlength cuenta unidades
  // UTF-16 y recortaría el borrador antes de poder corregirlo.
  const publish = page.getByRole('button', { name: 'Publicar' })
  await field.fill('a'.repeat(501))
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await expect(field).toHaveValue('a'.repeat(501))
  await expect(publish).toBeDisabled()
  await field.fill('a'.repeat(500))
  await expect(field).toHaveAttribute('aria-invalid', 'false')
  await expect(publish).toBeEnabled()
  await page.setViewportSize({ width: 390, height: 830 })
  await field.fill('Uno')
  await field.press('Enter')
  await expect(field).toHaveValue('Uno\n')
  await page.setViewportSize({ width: 1200, height: 800 })
  await field.press('End')
  await field.press('Shift+Enter')
  await expect(field).toHaveValue('Uno\n\n')
  await field.fill('Mensaje en composición')
  await field.dispatchEvent('keydown', { key: 'Enter', isComposing: true })
  await expect(field).toHaveValue('Mensaje en composición')
  await field.fill('Mensaje definitivo')
  await field.press('Enter')
  await expect(page.getByText('Mensaje definitivo', { exact: true })).toBeVisible()
  await expect(field).toHaveValue('')
})

test('el tirón de la historia se distingue de un toque o un desplazamiento breve', async ({ context, page }) => {
  await socialFixture(context)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/actividad')
  await page.getByRole('button', { name: 'Historia de Luis sin ver' }).click()
  const dialog = page.getByRole('dialog')
  const next = dialog.getByRole('button', { name: 'Siguiente' })
  await expect(next).toBeVisible()
  await expect(dialog.getByLabel('Comentario', { exact: true })).toHaveAttribute('maxlength', '500')
  // Dispatch coordinates directly so the desktop project can exercise the touch handler too.
  async function pull(distance: number) {
    await next.evaluate((element, dy) => {
      for (const phase of ['touchstart', 'touchend']) {
        const event = new Event(phase, { bubbles: true })
        const points = [{ clientX: 285, clientY: 120 + (phase === 'touchstart' ? 0 : dy) }]
        Object.assign(event, { touches: phase === 'touchstart' ? points : [], changedTouches: points })
        element.dispatchEvent(event)
      }
    }, distance)
  }
  await pull(16)
  await expect(dialog).toBeVisible()
  await pull(152)
  await expect(dialog).toHaveCount(0)
})
