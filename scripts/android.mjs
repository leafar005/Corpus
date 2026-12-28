import process from 'node:process'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { build } from 'vite'

const fixture = process.argv.includes('--fixture')
const release = process.argv.includes('--release')
await build({ mode: fixture ? 'android-fixture' : 'android' })
if (existsSync('dist/firebase-messaging-sw.js') ||
    readFileSync('dist/index.html', 'utf8').includes('apple-touch-startup-image')) {
  throw new Error('El paquete de Android contiene recursos exclusivos de la PWA.')
}
execFileSync(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', 'sync', 'android'], {
  stdio: 'inherit',
})
if (release || process.argv.includes('--debug')) {
  const win = process.platform === 'win32'
  execFileSync(
    win ? 'gradlew.bat' : './gradlew',
    release ? [':app:assembleRelease', ':app:bundleRelease'] : [':app:assembleDebug'],
    { cwd: 'android', stdio: 'inherit', shell: win },
  )
}
