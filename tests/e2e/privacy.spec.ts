import { expect, test } from './browser'
import { libraryFixture } from '../fixtures/library'
import { first } from '../fixtures/supabase'

test('el perfil conserva referencias heredadas y solo descarga imágenes con la sesión', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  const person = tables.users!.find(row => row.id === first)!
  const base = 'https://supabase.corpus.test/storage/v1/object/'
  const avatar = 'avatars/' + first + '/avatar.png'
  const banner = 'banners/' + first + '/banner.png'
  person.avatar_url = base + 'public/' + avatar
  person.banner_url = base + 'public/' + banner
  const requests: { path: string; authenticated: boolean }[] = []
  page.on('request', request => {
    if (request.url().startsWith(base) && request.method() === 'GET') requests.push({
      path: request.url().slice(base.length).split('?')[0]!,
      authenticated: Boolean(request.headers().authorization),
    })
  })
  await page.goto('/perfil')
  await expect.poll(async () => page.locator('main img[src^="blob:"]').evaluateAll(
    images => images.filter(node => (node as HTMLImageElement).naturalWidth > 0).length,
  )).toBeGreaterThanOrEqual(2)
  expect(requests.map(r => r.path)).toEqual(expect.arrayContaining([avatar, banner]))
  expect(requests.every(r => r.authenticated && !r.path.startsWith('public/'))).toBe(true)
  expect(person.avatar_url).toBe(base + 'public/' + avatar)
  expect(person.banner_url).toBe(base + 'public/' + banner)
})
