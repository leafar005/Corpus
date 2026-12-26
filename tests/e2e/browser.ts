import { expect, test as base } from '@playwright/test'

// Un contrato sin fixture falla antes de que el navegador envíe tráfico externo.
export const test = base.extend({
  context: async ({ context, browserName, serviceWorkers }, use) => {
    // Firefox puede rechazar el registro bloqueado por Playwright tras el primer render.
    // Modelamos un navegador sin la API solo en los casos que ya la desactivan.
    if (browserName === 'firefox' && serviceWorkers === 'block') {
      await context.addInitScript(() => { Reflect.deleteProperty(Navigator.prototype, 'serviceWorker') })
    }
    const unexpected: string[] = []
    await context.route(/^https?:\/\//, async route => {
      const { origin } = new URL(route.request().url())
      if (['http://127.0.0.1:4173', 'http://127.0.0.1:4174'].includes(origin)) return route.fallback()
      unexpected.push(origin)
      await route.abort()
    })
    await context.routeWebSocket(/^wss?:\/\/(?!127\.0\.0\.1:4174\/)/, socket => {
      unexpected.push(new URL(socket.url()).origin)
      socket.close()
    })
    await use(context)
    expect(unexpected, 'Solicitudes de red sin simular').toEqual([])
  },
})
export { expect }
