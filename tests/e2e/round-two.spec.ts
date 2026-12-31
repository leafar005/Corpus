import { randomUUID } from 'node:crypto'
import { test, expect } from './browser'
import { libraryFixture } from '../fixtures/library'
import { socialFixture, current, review, now } from '../fixtures/social'
import { first, second } from '../fixtures/supabase'

test('Inicio continúa al soltar el botón, mantiene el fondo anterior y cambia solo de juego', async ({
  page, context, hasTouch,
}) => {
  const { tables } = await libraryFixture(context)
  tables.user_games = [41, 43].map((game_id) => ({ game_id, user_id: first, status: 'playing' }))
  tables.reviews = [
    { game_id: 41, user_id: first, status: 'playing', completion_type: 'on_hold', created_at: '2021-01-01' },
    { game_id: 41, user_id: first, status: 'playing', completion_type: 'none', created_at: '2025-01-01' },
  ]
  await context.route('**/igdb-proxy', (route) => route.fulfill({
    json: [41, 43].map((id) => ({ id, screenshots: [{ image_id: 'sc' + id }] })),
  }))
  await context.route('https://images.igdb.com/**', (route) =>
    route.fulfill({ path: 'src/features/catalog/cyberpunk-wide.webp' }),
  )
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/inicio')
  const hero = page.getByRole('region', { name: 'Destacados' })
  const picture = hero.locator('img[data-ready]:not([data-prev])')
  await expect(picture).toHaveCSS('opacity', '1')
  const next = hero.getByRole('button', { name: 'Imagen siguiente' })
  const options = { position: { x: 18, y: 47 } }
  if (hasTouch) await next.tap(options)
  else await next.click(options)
  await expect(hero).toHaveAttribute('data-paused', 'false')
  await expect(hero.getByRole('img', { name: 'Destacado 2 de 2' })).toBeVisible()
  await expect(picture).toHaveAttribute('src', /sc43/)
  const progress = hero.locator('[data-phase=active]')
  const x = () => picture.evaluate((el) => el.getBoundingClientRect().x)
  const width = () => progress.evaluate((el) => el.getBoundingClientRect().width)
  const initialX = await x()
  const initialWidth = await width()
  await expect.poll(x).toBeGreaterThan(initialX + 1)
  await expect.poll(width).toBeGreaterThan(initialWidth + 2)
  await expect(picture).toHaveCSS('animation-timing-function', /linear/)
  await expect(hero.locator('[data-prev]')).toHaveCount(0)
  await progress.evaluate((el) => { el.getAnimations()[0]!.currentTime = 9700 })
  await expect(hero.getByRole('img', { name: 'Destacado 1 de 2' })).toBeVisible()
  await expect(picture).toHaveAttribute('src', /sc41/)
})

test('guardar una partida antigua como platino sustituye la nota y el estado en ficha, biblioteca y perfil', async ({
  context, page,
}) => {
  const { tables } = await libraryFixture(context)
  tables.user_games!.push({ user_id: first, game_id: 41, status: 'playing', rating: 3 })
  tables.reviews!.push({
    user_id: first, game_id: 41, id: review, status: 'playing', rating: 3,
    completion_type: 'on_hold', created_at: '2025-01-01', played_until: '2025-01-01',
  })
  await page.goto('/mis-juegos/41')
  await page.getByRole('button', { name: 'Opciones de reseñas' }).click()
  await page.getByRole('menuitem', { name: 'Añadir reseña' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'Terminado' }).check()
  const sub = dialog.getByRole('group', { name: 'Tipo de completado' })
  await expect(sub).toBeVisible()
  await sub.getByRole('radio', { name: 'Platino' }).check()
  await dialog.getByRole('combobox', { name: 'Plataforma', exact: true }).selectOption('PS1')
  await dialog.getByRole('spinbutton', { name: 'Nota global' }).fill('9.5')
  await dialog.getByLabel('Fin de partida').fill('2020-03-10')
  await dialog.getByLabel('Comentario').fill('Nueva partida')
  await dialog.getByRole('button', { name: 'Guardar reseña' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Platino · Registrar/ })).toBeVisible()
  await expect(page.locator('[data-state=completed]').last()).toContainText('Platino')
  // Reproduce el resumen obsoleto del servidor, ordenado por fin de partida.
  Object.assign(tables.user_games!.find((r) => r.user_id === first && r.game_id === 41)!, {
    status: 'playing', rating: 3, last_played_at: '2025-01-01',
  })
  await page.goto('/mis-juegos?vista=biblioteca')
  const game = page.locator('a[href="/mis-juegos/41"]')
  await expect(game.locator('[data-extra="100_percent"]')).toBeVisible()
  await expect(game.locator('[title="9.5"]')).toBeVisible()
  await page.locator('summary[aria-label="Filtros y orden"]').click()
  await page.getByLabel('Ordenar por').selectOption('rating')
  await page.getByRole('button', { name: /^Plataforma/ }).click()
  const platform = page.getByRole('checkbox', { name: 'PS1', exact: true })
  await platform.check()
  await expect(game).toBeVisible()
  await expect(page.locator('a[href="/mis-juegos/43"]')).toHaveCount(0)
  await platform.uncheck()
  await page.locator('summary[aria-label="Filtros y orden"]').click()
  await expect(page.locator('a[href="/mis-juegos/41"], a[href="/mis-juegos/43"]').first()).toHaveAttribute('href', '/mis-juegos/41')
  await page.getByLabel('Estado', { exact: true }).selectOption('completed')
  await expect(game).toBeVisible()
  await expect(page.locator('a[href="/mis-juegos/43"]')).toHaveCount(0)
  await page.goto('/perfil')
  await expect(page.getByRole('link', { name: /002 Terminados/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /001 Platinos/ })).toBeVisible()
  await page.goto('/inicio')
  await expect(page.getByText('No tienes juegos en curso.')).toBeVisible()
})

test('el texto del título limita el enlace y la barra sigue al juego en las dos rutas de lectura', async ({
  page, context, hasTouch,
}) => {
  const { tables } = await socialFixture(context, second)
  Object.assign(tables.reviews![0]!, {
    rating: 6.1, rating_gameplay: 8.2, platform: 'PS1', completion_type: 'story',
    played_from: '2026-02-28', played_until: '2026-03-30', play_time_hours: 1.5,
    progress_percent: 69, is_replay: true, replay_number: 1,
  })
  tables.users![0]!.avatar_url = 'https://images.igdb.com/avatar.jpg'
  tables.games![0]!.cover_url = 'https://images.igdb.com/portrait.jpg'
  for (let i = 0; i < 12; i++) tables.review_comments!.push({
    id: randomUUID(), user_id: first, post_id: current, review_id: review, content: 'Buen juego', created_at: now,
  })
  const top = hasTouch ? 52 : 0
  for (const path of ['/actividad', '/actividad/post/' + current, '/actividad/resena/' + review]) {
    await page.goto(path)
    await page.evaluate((inset) => document.documentElement.style.setProperty('--safe-top', inset + 'px'), top)
    const link = page.getByRole('link', { name: 'Horizonte II', exact: true }).first()
    await link.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const rect = (await link.boundingBox())!
    await page.mouse.click(rect.x + rect.width + 12, rect.y + rect.height / 2)
    await expect(page).toHaveURL(path)
    await expect(page.locator('strong[data-state=beaten] svg').first()).toBeVisible()
    await expect(page.locator('a[aria-label=Ana] img').first()).toBeVisible()
    const body = page.locator('[data-review]').first()
    await expect(body).toContainText('1.5 h')
    if (path === '/actividad') {
      await expect(body.locator('[data-platform], meter')).toHaveCount(0)
      await expect(body).not.toContainText('69 %')
    } else {
      const logo = body.locator('[data-platform] > span')
      await expect(logo).toHaveCSS('color', 'rgb(255, 255, 255)')
      expect(await logo.evaluate(el => getComputedStyle(el, '::before').maskImage)).toContain('playstation')
      await expect(page.getByRole('meter', { name: 'Jugabilidad' })).toBeVisible()
      await expect(page.locator('time[datetime="2026-02-28"]')).toBeVisible()
      await expect(page.locator('time[datetime="2026-03-30"]')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 440))
      const bar = page.locator('[data-page-bar]')
      await expect(bar.locator('[data-caption]')).toHaveText('Horizonte II')
      expect((await bar.boundingBox())!.y).toBeCloseTo(top, 0)
      await page.evaluate(() => window.scrollTo(0, 0))
      await expect(bar.locator('[data-caption]')).toBeHidden()
    }
    await link.click()
    await expect(page).toHaveURL('/actividad/41')
  }
})

test('perfil compacto con pestañas, buscadores y portada ampliable con vuelta a la ficha', async ({
  page, context,
}) => {
  const { tables } = await socialFixture(context, second)
  for (let i = 0; i < 14; i++)
    tables.reviews!.push({ ...tables.reviews![0], id: randomUUID(), comment: 'Otra partida' })
  await page.goto('/perfil?vista=resenas')
  const profile = page.locator('[data-profile-bar]')
  await expect(profile.getByText('@luis')).toHaveCount(0)
  for (const tab of ['Reseñas', 'Diario']) {
    await profile.getByRole('link', { name: tab, exact: true }).click()
    const search = page.getByRole('searchbox', { name: 'Buscar juego' })
    await expect(search.locator('..').locator('svg')).toBeVisible()
    await search.fill('zzz')
    await expect(page.getByText('No hay registros para esta selección.')).toBeVisible()
    await search.clear()
    await page.evaluate(() => window.scrollTo(0, 540))
    await expect(profile.getByText('@luis')).toBeVisible()
    await expect(profile.getByRole('link', { name: tab, exact: true })).toBeInViewport()
  }
  await page.goto('/perfil/41')
  await page.getByRole('button', { name: /Ampliar portada de/ }).click()
  const viewer = page.getByRole('dialog')
  await expect(viewer.getByRole('img', { name: /Horizonte II/ })).toHaveAttribute('src', /t_original.*co41/)
  await viewer.getByRole('img', { name: /Horizonte II/ }).click()
  await expect(viewer.locator('[data-zoomed]')).toHaveAttribute('data-zoomed', 'true')
  await viewer.getByRole('button', { name: 'Cerrar' }).click()
  await page.evaluate(() => window.scrollTo(0, 500))
  await expect(page.locator('[data-page-bar] [data-caption]')).toHaveText('Horizonte II')
  await page.getByRole('button', { name: 'Volver', exact: true }).click()
  await expect(page).toHaveURL(/\/perfil(?:\?vista=diario)?$/)
})

test('Inicio pausa el fondo y el avance durante el scroll y respeta la pausa manual', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  tables.user_games = [41, 43].map(game_id => ({ game_id, user_id: first, status: 'playing' }))
  await context.route('**/igdb-proxy', route => route.fulfill({
    json: [41, 43].map(id => ({ id, screenshots: [{ image_id: 'sc' + id }] })),
  }))
  await context.route('https://images.igdb.com/**', route =>
    route.fulfill({ path: 'src/features/catalog/cyberpunk-wide.webp' }),
  )
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/inicio')
  const hero = page.getByRole('region', { name: 'Destacados' })
  const picture = hero.locator('img[data-ready]:not([data-prev])')
  await expect(picture).toHaveCSS('opacity', '1')
  const progress = hero.locator('[data-phase=active]')
  await expect(progress).toHaveCSS('animation-play-state', 'running')
  const paused = await hero.evaluate(async (region) => {
    const bar = region.querySelector('[data-phase=active]')!
    const background = region.querySelector('img[data-ready]:not([data-prev])')!
    for (let frame = 1; frame <= 20; frame++) {
      window.scrollTo({ top: frame * 3, behavior: 'instant' })
      await new Promise(requestAnimationFrame)
      if (getComputedStyle(bar).animationPlayState === 'paused' &&
          getComputedStyle(background).animationPlayState.endsWith('paused')) return true
    }
    return false
  })
  expect(paused).toBe(true)
  await expect(progress).toHaveCSS('animation-play-state', 'running')
  await expect(picture).toHaveCSS('animation-play-state', /running$/)
  await hero.getByRole('button', { name: 'Pausar' }).press('Enter')
  await page.evaluate(() => window.scrollTo(0, 0))
  const resume = hero.getByRole('button', { name: 'Reanudar' })
  await expect(resume).toBeVisible()
  // The keyboard pause must survive the end of the scroll gesture.
  await page.waitForTimeout(250)
  await expect(progress).toHaveCSS('animation-play-state', 'paused')
  await resume.press('Enter')
  await expect(progress).toHaveCSS('animation-play-state', 'running')
})
