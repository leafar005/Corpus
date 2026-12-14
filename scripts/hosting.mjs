import console from 'node:console'
import { mkdir, writeFile } from 'node:fs/promises'
import process from 'node:process'
import { build } from 'vite'

const hashes = (process.env.ANDROID_APP_LINKS_SHA256 || '')
  .split(',')
  .map((s) => s.trim().toUpperCase())
  .filter(Boolean)
if (hashes.some((hash) => !/^(?:[\dA-F]{2}:){31}[\dA-F]{2}$/.test(hash))) {
  throw new Error('ANDROID_APP_LINKS_SHA256 requiere huellas SHA-256 en hexadecimal separadas por comas.')
}
await build({ mode: 'hosting' })
if (hashes.length) {
  const links = [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'com.rafaelcasado.corpus.corpus',
        sha256_cert_fingerprints: [...new Set(hashes)],
      },
    },
  ]
  await mkdir('dist/.well-known', { recursive: true })
  await writeFile('dist/.well-known/assetlinks.json', JSON.stringify(links, null, 2))
} else {
  console.warn('App Links sin asociación. Falta la huella pública del certificado de distribución.')
}
