import { expect, test } from './browser'
import { first, mockSupabase, sessionFor } from '../fixtures/supabase'

test('cancelación y reautenticación antes de la baja, reintento y recibo', async ({ context, page }) => {
  await mockSupabase(context)
  await context.addInitScript(session => localStorage.setItem('sb-supabase-auth-token', JSON.stringify(session)), sessionFor(first))
  const attempts: unknown[] = []
  await context.route('**/functions/v1/delete-account', route => {
    attempts.push(route.request().postDataJSON())
    return attempts.length === 1 ? route.fulfill({ status: 503, json: { result: 'retry' } })
      : route.fulfill({ json: { result: 'deleted' } })
  })
  await page.goto('/cuenta')
  const open = page.getByRole('button', { name: 'Eliminar mi cuenta' })
  await open.click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: 'Cancelar' }).click()
  await open.click()
  const confirm = async (value: string) => {
    await modal.getByLabel('Contraseña', { exact: true }).fill(value)
    await modal.getByLabel(/Escribe ELIMINAR/).fill('ELIMINAR')
    await modal.getByRole('button', { name: 'Eliminar definitivamente' }).click()
  }
  await confirm('incorrecta')
  await expect(modal.getByRole('alert')).toContainText('contraseña')
  expect(attempts).toEqual([])
  await confirm('prueba-corpus')
  await expect(modal.getByRole('alert')).toContainText('No se confirmó')
  await confirm('prueba-corpus')
  await expect(page.getByRole('dialog', { name: 'Cuenta eliminada' })).toBeVisible()
  expect(attempts).toEqual(Array(2).fill({ owner: first, confirmation: 'ELIMINAR' }))
})
