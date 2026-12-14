import assert from 'node:assert/strict'
import { appendFile, cp, mkdir, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import console from 'node:console'

const input = process.argv[2]
assert.ok(input, 'Indica la carpeta build/web de la compilación Flutter anterior.')
const destination = resolve('artifacts', 'rollback-' + Date.now())
for (const name of ['index.html', 'main.dart.js', 'firebase-messaging-sw.js']) {
  assert.ok((await stat(join(input, name))).isFile())
}
await mkdir('artifacts', { recursive: true })
await cp(input, destination, { recursive: true, force: false, errorOnExist: true })
// Only retire the root worker. Flutter still registers its separate messaging scope.
// The user can finish editing in the open tab before reloading the previous client.
await appendFile(
  join(destination, 'firebase-messaging-sw.js'),
  `
if (new URL(self.registration.scope).pathname === '/') {
  self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
  self.addEventListener('activate', event => event.waitUntil((async () => {
    const keys = await caches.keys()
    for (const key of keys) {
      if (key === 'corpus-public-v1' || key === 'workbox-precache-v2-' + self.registration.scope) {
        await caches.delete(key)
      }
    }
    await self.registration.unregister()
  })()))
}
`,
)
console.log(destination)
