import { expect, test } from './browser'
import type { Locator, Page } from '@playwright/test'
import { catalogFixture } from '../fixtures/catalog'
import { libraryFixture } from '../fixtures/library'
import { socialFixture } from '../fixtures/social'
import { first, second } from '../fixtures/supabase'

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const animate = Element.prototype.animate
    Element.prototype.animate = function (frames, options) {
      const animation = animate.call(this, frames, options)
      if (!animation.id) return animation
      const root = document.documentElement
      if (animation.id === 'tab-exit') {
        root.dataset.testExit = String((animation.effect as KeyframeEffect).getKeyframes().at(-1)?.transform)
        return animation
      }
      root.dataset.testMotion = animation.id
      root.dataset.testStart = String((animation.effect as KeyframeEffect).getKeyframes()[0]?.transform)
      if (animation.id === 'game-cover') {
        root.dataset.testTarget = document.querySelector('[data-carousel] [data-cover-target]') ? 'strip' : document.querySelector('[data-index] [data-cover-target]') ? 'grid' : 'detail'
      }
      return animation
    }
  })
})

async function pauseMotions(page: Page, ids: string[]) {
  await page.addInitScript(names => {
    const animate = Element.prototype.animate
    Element.prototype.animate = function (frames, options) {
      const animation = animate.call(this, frames, options)
      if (names.includes(animation.id)) {
        animation.pause()
        animation.currentTime = 45
      }
      return animation
    }
  }, ids)
}

async function finishMotion(page: Page, id: string) {
  await page.evaluate(name => document.getAnimations().find(a => a.id === name)!.finish(), id)
}

async function selectTab(nav: Locator, name: string, direction: 'left' | 'right', motion = 'section-slide') {
  const link = nav.getByRole('link', { name, exact: true })
  const root = nav.page().locator('html')
  await root.evaluate(el => { delete el.dataset.testMotion; delete el.dataset.testExit })
  await link.click()
  await expect(link).toHaveAttribute('aria-current', 'page')
  await expect(root).toHaveAttribute('data-test-motion', motion)
  // The new page enters from the selected side. The indicator moves toward that side.
  await expect(root).toHaveAttribute('data-test-start', direction === 'right' ? 'translateX(100%)' : 'translateX(-100%)')
  await expect(root).toHaveAttribute('data-test-exit', direction === 'right' ? 'translateX(-100%)' : 'translateX(100%)')
  const start = await link.evaluate(el => parseFloat(getComputedStyle(el, '::before').getPropertyValue('--from-x')))
  expect(Math.sign(start)).toBe(direction === 'right' ? -1 : 1)
}

test('el avatar sigue disponible durante la transición y se libera al terminar', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  tables.users![0]!.avatar_url = 'https://supabase.corpus.test/storage/v1/object/public/avatars/' + first + '/foto.png'
  await pauseMotions(page, ['page-previous', 'tab-exit'])
  await page.goto('/perfil')
  const photo = page.locator('[data-profile-avatar] img[src^="blob:"]')
  await expect(photo).toBeVisible()
  const url = await photo.getAttribute('src')
  const available = () => page.evaluate(async src => {
    try { return (await fetch(src!)).ok } catch { return false }
  }, url)
  const tabs = page.getByRole('navigation', { name: 'Pestañas de Corpus' })
  await tabs.getByRole('link', { name: 'Mis juegos', exact: true }).click()
  await expect(page.locator('[data-tab-exit] [data-profile-avatar] img')).toHaveAttribute('src', url!)
  expect(await available()).toBe(true)
  await finishMotion(page, 'page-previous')
  await expect(page.locator('[data-tab-exit]')).toHaveCount(0)
  expect(await available()).toBe(false)
})

test('el panel y el indicador siguen la posición elegida en Perfil y Mis juegos', async ({ context, page }) => {
  await libraryFixture(context)
  await page.goto('/perfil')
  const profile = page.getByRole('navigation', { name: 'Secciones del perfil' })
  await selectTab(profile, 'Reseñas', 'right')
  await selectTab(profile, 'Juegos', 'left')
  const tabs = page.getByRole('navigation', { name: 'Pestañas de Corpus' })
  await selectTab(tabs, 'Mis juegos', 'left', 'page-previous')
  const library = page.getByRole('navigation', { name: 'Secciones de Mis juegos' })
  await selectTab(library, 'Mi biblioteca', 'right')
  await selectTab(library, 'En curso y por jugar', 'left')
  await selectTab(tabs, 'Perfil', 'right', 'page-next')
  await expect(page.locator('[data-tab-exit]')).toHaveCount(0)
})

test('la ficha y la barra móvil mantienen el sentido al recuperar una pestaña abierta', async ({ context, page }) => {
  await catalogFixture(context, true)
  await page.goto('/buscar/41')
  const game = page.getByRole('navigation', { name: 'Secciones de la ficha' })
  await selectTab(game, 'Medios', 'right')
  await selectTab(game, 'Información', 'left')
  const tabs = page.getByRole('navigation', { name: 'Pestañas de Corpus' })
  await selectTab(tabs, 'Inicio', 'left', 'page-previous')
  await selectTab(tabs, 'Explorar', 'right', 'page-next')
  await expect(game).toBeVisible()
  await expect(page.locator('[data-tab-exit]')).toHaveCount(0)
})

test('a mitad del cambio las dos vistas comparten el borde y solo la nueva admite interacción', async ({ context, page }) => {
  await libraryFixture(context)
  await pauseMotions(page, ['section-slide', 'tab-exit', 'page-previous'])
  await page.goto('/perfil')
  const nav = page.getByRole('navigation', { name: 'Secciones del perfil' })
  const tabs = page.getByRole('navigation', { name: 'Pestañas de Corpus' })
  const exit = page.locator('[data-tab-exit]')
  await expect(page.getByText('Hall of Fame', { exact: true })).toBeVisible()
  const before = await tabs.boundingBox()
  await nav.getByRole('link', { name: 'Juegos' }).click()
  await expect(exit).toHaveAttribute('inert', '')
  await expect(exit).toHaveAttribute('aria-hidden', 'true')
  await expect(exit.locator('[id]')).toHaveCount(0)
  const oldSection = (await exit.locator(':scope > div').boundingBox())!
  const section = (await page.locator('[data-section-panel]').boundingBox())!
  expect(oldSection.x).toBeLessThan(0)
  expect(oldSection.x + oldSection.width).toBeCloseTo(section.x, 0)
  // Interrupt a section slide with a main tab change.
  await tabs.getByRole('link', { name: 'Mis juegos', exact: true }).click()
  // The pending section also has one exit layer. Wait for its replacement
  // before measuring the page, otherwise WebKit can detach the old element.
  const pageExit = page.locator('main#contenido + [data-tab-exit] > div')
  await expect(pageExit).toBeVisible()
  await expect(exit).toHaveCount(1)
  const oldPage = (await pageExit.boundingBox())!
  const main = (await page.locator('main#contenido').boundingBox())!
  expect(main.x).toBeLessThan(0)
  expect(main.x + main.width).toBeCloseTo(oldPage.x, 0)
  expect(await tabs.boundingBox()).toEqual(before)
  await page.evaluate(() => document.getAnimations().filter(a => a.id).forEach(a => a.finish()))
  await expect(exit).toHaveCount(0)
})

test('los filtros se despliegan, invierten el movimiento y se recogen en las tres vistas', async ({ context, page }) => {
  await libraryFixture(context)
  await pauseMotions(page, ['filters-open', 'filters-close'])
  for (const path of ['/buscar', '/mis-juegos?vista=biblioteca', '/perfil?vista=juegos']) {
    await page.goto(path)
    const toggle = page.locator('summary[aria-label="Filtros y orden"]')
    const body = page.locator('details[open] > div').first()
    await toggle.press('Enter')
    await expect(page.locator('html')).toHaveAttribute('data-test-motion', 'filters-open')
    const opening = await body.evaluate(el => {
      const animation = el.getAnimations().find(a => a.id === 'filters-open')!
      animation.currentTime = 120
      return { duration: animation.effect!.getTiming().duration, visible: el.clientHeight / el.scrollHeight }
    })
    expect(opening.duration).toBeGreaterThanOrEqual(380)
    expect(opening.visible).toBeGreaterThan(.1)
    expect(opening.visible).toBeLessThan(.6)
    const height = await body.evaluate(el => [el.clientHeight, el.scrollHeight])
    expect(height[0]).toBeGreaterThan(0)
    expect(height[0]).toBeLessThan(height[1]!)
    await toggle.click()
    await expect(page.locator('html')).toHaveAttribute('data-test-motion', 'filters-close')
    expect(await body.evaluate(el => el.getAnimations().find(a => a.id === 'filters-close')!.effect!.getTiming().duration)).toBe(220)
    expect(await body.evaluate(el => el.clientHeight)).toBeLessThan(height[0]!)
    await toggle.click()
    await finishMotion(page, 'filters-open')
    await expect(page.getByLabel('Ordenar por')).toBeVisible()
    await toggle.press('Space')
    await finishMotion(page, 'filters-close')
    await expect(body).toHaveCount(0)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await toggle.click()
    await expect(page.getByLabel('Ordenar por')).toBeVisible()
    await toggle.click()
    await expect(body).toHaveCount(0)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
  }
})

test('Amigos y las publicaciones se superponen a Actividad y se retiran por la derecha', async ({ context, page }) => {
  await socialFixture(context, second)
  await pauseMotions(page, ['page-forward', 'page-back'])
  await page.goto('/actividad')
  const stage = page.locator('main#contenido')
  const nav = page.getByRole('navigation', { name: 'Pestañas de Corpus' })
  const layer = page.locator('[data-page-layer]')
  const width = page.viewportSize()!.width
  for (const name of [/^Amigos/, /^Abrir publicación/]) {
    const target = page.getByRole('link', { name }).first()
    await expect(target).toBeVisible()
    const before = await nav.boundingBox()
    await target.press('Enter')
    await expect(layer).toHaveAttribute('data-page-layer', 'forward')
    await expect(layer).toHaveAttribute('inert', '')
    expect((await layer.boundingBox())!.x).toBe(0)
    const entering = (await stage.boundingBox())!.x
    expect(entering).toBeGreaterThan(0)
    expect(entering).toBeLessThan(width)
    expect(await nav.boundingBox()).toEqual(before)
    await finishMotion(page, 'page-forward')
    await expect(layer).toHaveCount(0)
    await page.goBack()
    await expect(layer).toHaveAttribute('data-page-layer', 'back')
    expect((await stage.boundingBox())!.x).toBe(0)
    const leaving = (await layer.boundingBox())!.x
    expect(leaving).toBeGreaterThan(0)
    expect(leaving).toBeLessThan(width)
    await finishMotion(page, 'page-back')
    await expect(layer).toHaveCount(0)
    await expect(page).toHaveURL('/actividad')
  }
})

test('la portada sigue al juego mientras carga y vuelve a la fila correcta si está repetido', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  const url = 'https://images.igdb.com/profile.jpg'
  tables.games![1]!.cover_url = url
  tables.hall_of_fame!.push({ user_id: first, game_id: 43, pin_order: 5 })
  await page.goto('/perfil')
  const root = page.locator('html')
  const game = page.locator('ul[data-carousel] a[href="/perfil/43"]')
  await game.locator('img[data-ready]').waitFor()
  await expect(page.locator('a[data-game-cover][href="/perfil/43"]')).toHaveCount(2)
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await context.route('**/rest/v1/games?*', async route => { await gate; return route.fallback() })
  await game.click()
  try {
    await expect(page.locator('[data-skeleton="detail"] [data-poster] img')).toHaveAttribute('src', url)
    await expect(root).toHaveAttribute('data-test-motion', 'game-cover')
    await expect(root).toHaveAttribute('data-test-start', /translate.*scale/)
    await expect(root).toHaveAttribute('data-test-target', 'detail')
    await expect(page.locator('[data-page-layer]')).toHaveCount(0)
    await expect(page.locator('[data-cover-flight]')).toHaveCount(0)
  } finally { release() }
  await page.getByRole('button', { name: 'Volver', exact: true }).click()
  await expect(game).toBeInViewport()
  await expect(root).toHaveAttribute('data-test-target', 'strip')
  await expect(page.locator('[data-cover-target], body > img')).toHaveCount(0)
})

test('al avanzar y volver se deslizan las páginas y al cambiar de sección solo se mueve el panel', async ({ context, page }) => {
  await libraryFixture(context)
  await page.goto('/perfil')
  const root = page.locator('html')
  await page.getByRole('link', { name: 'Ajustes', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Volver al perfil' })).toBeVisible()
  await expect(root).toHaveAttribute('data-test-motion', 'page-forward')
  await page.goBack()
  await expect(page.getByRole('link', { name: 'Ajustes', exact: true })).toBeVisible()
  await expect(root).toHaveAttribute('data-test-motion', 'page-back')
  const nav = page.getByRole('navigation', { name: 'Secciones del perfil' })
  await nav.getByRole('link', { name: 'Juegos' }).click()
  await expect(root).toHaveAttribute('data-test-motion', 'section-slide')
  await expect(page.locator('[data-section-panel]')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('Perfil y Ajustes conservan el foco del teclado en móvil sin copiar la página', async ({ context, page }) => {
  await libraryFixture(context)
  await pauseMotions(page, ['page-forward', 'page-back'])
  await page.goto('/perfil')
  const settings = page.locator('main a[aria-label="Ajustes"]')
  const back = page.locator('main a[aria-label="Volver al perfil"]')
  await settings.focus()
  await settings.press('Enter')
  await expect(back).toBeFocused()
  await expect(page.locator('[data-page-layer]')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-test-start', 'translateX(24px)')
  await back.press('Enter')
  await expect(settings).toBeFocused()
  await expect(page.locator('[data-page-layer]')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-test-start', 'translateX(-24px)')
})

test('volver restaura el desplazamiento horizontal de la fila y limpia la portada si se interrumpe', async ({ page, context }) => {
  const { tables } = await libraryFixture(context)
  for (let id = 100; id < 111; id++) {
    tables.games!.push({ igdb_id: id, title: 'Juego ' + id, cover_url: 'https://images.igdb.com/' + id + '.jpg' })
    tables.user_games!.push({ user_id: first, game_id: id, status: 'beaten' })
  }
  await page.goto('/perfil')
  const strip = page.locator('[data-carousel="Terminados"]')
  const game = strip.locator('a[data-game-cover]').last()
  await game.scrollIntoViewIfNeeded()
  await game.locator('img[data-ready]').waitFor()
  const left = await strip.evaluate(node => node.scrollLeft)
  expect(left).toBeGreaterThan(0)
  await game.click()
  await expect(page.locator('html')).toHaveAttribute('data-test-target', 'detail')
  await page.goBack()
  await expect(page.locator('html')).toHaveAttribute('data-test-target', 'strip')
  await expect(game).toBeInViewport()
  expect(Math.abs(await strip.evaluate(node => node.scrollLeft) - left)).toBeLessThan(2)
  await page.getByRole('link', { name: 'Explorar', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-test-motion', 'page-previous')
  await expect(page.locator('[data-cover-target], [data-cover-flight], body > img')).toHaveCount(0)
})

test('se respeta la reducción de movimiento y cambiarla no requiere recargar', async ({ page, context }) => {
  await catalogFixture(context, true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/buscar?q=Horizonte')
  await page.locator('a[href="/buscar/41"]').click()
  await page.getByRole('link', { name: 'Medios', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Ampliar imagen 1' })).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-test-motion')
  expect(await page.evaluate(() => document.getAnimations().some(a => a.id === 'section-slide'))).toBe(false)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByRole('link', { name: 'Información', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-test-motion', 'section-slide')
})

test('desactivar las transiciones persiste en este dispositivo y permite volver a activarlas', async ({ page, context }) => {
  await libraryFixture(context)
  await page.goto('/ajustes?seccion=apariencia')
  const toggle = page.getByRole('checkbox', { name: 'Desactivar transiciones' })
  await expect(toggle).not.toBeChecked()
  await toggle.check()
  const root = page.locator('html')
  await expect(root).toHaveAttribute('data-no-motion')
  await page.reload()
  await expect(toggle).toBeChecked()
  await page.getByRole('link', { name: 'Volver a ajustes' }).click()
  await page.getByRole('link', { name: 'Volver al perfil' }).click()
  const nav = page.getByRole('navigation', { name: 'Secciones del perfil' })
  await nav.getByRole('link', { name: 'Juegos' }).click()
  await expect(nav.getByRole('link', { name: 'Juegos' })).toHaveAttribute('aria-current', 'page')
  await expect(root).not.toHaveAttribute('data-test-motion')
  await page.getByRole('link', { name: 'Ajustes', exact: true }).click()
  await page.getByRole('link', { name: 'Apariencia', exact: true }).click()
  await toggle.uncheck()
  await expect(root).not.toHaveAttribute('data-no-motion')
  await page.getByRole('link', { name: 'Volver a ajustes' }).click()
  await expect(root).toHaveAttribute('data-test-motion', 'page-back')
})

test('Inicio recupera el destacado elegido al volver de la ficha', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  tables.user_games = [41, 43].map(game_id => ({ user_id: first, game_id, status: 'playing' }))
  for (const game of tables.games!) game.cover_url = 'https://images.igdb.com/' + game.igdb_id + '.jpg'
  await context.route('https://images.igdb.com/**', route =>
    route.fulfill({ path: 'src/features/catalog/cyberpunk-portrait.webp' }),
  )
  await page.goto('/inicio')
  const hero = page.getByRole('region', { name: 'Destacados' })
  await hero.getByRole('button', { name: 'Imagen siguiente' }).click({ position: { x: 18, y: 47 } })
  const link = hero.locator('a[data-game-cover][href="/inicio/43"]')
  await link.locator('img').evaluate((img: HTMLImageElement) => img.decode())
  await link.click()
  await expect(page.locator('html')).toHaveAttribute('data-test-motion', 'game-cover')
  await page.getByRole('button', { name: 'Volver', exact: true }).click()
  await expect(link).toBeInViewport()
  await expect(hero.getByRole('img', { name: 'Destacado 2 de 2' })).toBeVisible()
})

test('Inicio funde la carátula al pasar de un juego a otro y respeta la reducción de movimiento', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  tables.user_games = [41, 43].map(game_id => ({ user_id: first, game_id, status: 'playing' }))
  for (const game of tables.games!) game.cover_url = 'https://images.igdb.com/' + game.igdb_id + '.jpg'
  await context.route('https://images.igdb.com/**', route =>
    route.fulfill({ path: 'src/features/catalog/cyberpunk-portrait.webp' }),
  )
  await page.goto('/inicio')
  const hero = page.getByRole('region', { name: 'Destacados' })
  const firstCover = hero.locator('a[data-game-cover][href="/inicio/41"] img[data-ready]')
  await firstCover.waitFor()
  await expect(hero.locator('img[data-prev]')).toHaveCount(0)
  await expect(firstCover).not.toHaveAttribute('data-entering')

  await hero.getByRole('button', { name: 'Imagen siguiente' }).click({ position: { x: 18, y: 47 } })
  const prev = hero.locator('img[data-prev][src$="/41.jpg"]')
  const nextCover = hero.locator('a[data-game-cover][href="/inicio/43"] img[src$="/43.jpg"]')
  await expect(prev).toBeVisible()
  await expect(nextCover).toBeVisible()
  const prevBox = (await prev.boundingBox())!
  const nextBox = (await nextCover.boundingBox())!
  expect(Math.abs(prevBox.x - nextBox.x)).toBeLessThan(1)
  expect(Math.abs(prevBox.y - nextBox.y)).toBeLessThan(1)
  expect(Math.abs(prevBox.width - nextBox.width)).toBeLessThan(1)
  expect(Math.abs(prevBox.height - nextBox.height)).toBeLessThan(1)
  await expect(prev).toHaveCount(0)
  await expect(nextCover).toHaveCSS('opacity', '1')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await hero.getByRole('button', { name: 'Imagen anterior' }).click({ position: { x: 18, y: 47 } })
  await expect(hero.locator('a[data-game-cover][href="/inicio/41"] img')).toBeVisible()
  await expect(hero.locator('img[data-prev]')).toHaveCount(0)
})

test('la portada vuelve a la fila virtual de la biblioteca', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  for (let id = 100; id < 230; id++) {
    tables.games!.push({ igdb_id: id, title: 'Juego ' + id, cover_url: 'https://images.igdb.com/' + id + '.jpg' })
    tables.user_games!.push({ user_id: first, game_id: id, status: 'beaten' })
  }
  await page.goto('/mis-juegos?vista=biblioteca')
  await page.locator('[data-index] a[data-game-cover]').first().waitFor()
  await page.evaluate(() => scrollTo(0, 2500))
  const card = page.locator('[data-index] a[data-game-cover]')
  await expect(page.locator('[data-index]').first()).not.toHaveAttribute('data-index', '0')
  const href = await card.evaluateAll(links => links.find(link => {
    const rect = link.getBoundingClientRect()
    return rect.top > 100 && rect.bottom < innerHeight - 100
  })?.getAttribute('href'))
  expect(href).toBeTruthy()
  const game = page.locator('a[href="' + href + '"]')
  await game.locator('img[data-ready]').waitFor()
  await game.click()
  await expect(page.locator('html')).toHaveAttribute('data-test-motion', 'game-cover')
  await page.getByRole('button', { name: 'Volver', exact: true }).click()
  await expect(game).toBeInViewport()
  await expect(page.locator('html')).toHaveAttribute('data-test-target', 'grid')
  await expect(page.locator('[data-cover-target],body > img')).toHaveCount(0)
})
