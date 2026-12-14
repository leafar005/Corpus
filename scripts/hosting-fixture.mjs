import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import process from 'node:process'
import assert from 'node:assert/strict'

const fixture = JSON.parse(await readFile('tests/fixtures/config.json', 'utf8'))
// Exercise the original Vercel environment names without inheriting any deployment values.
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/^(?:VITE_|FIREBASE_|SUPABASE_|APP_REDIRECT_URL|ANDROID_APP_LINKS_SHA256)/.test(name),
  ),
)
for (const [name, value] of Object.entries(fixture)) env[name.slice(5)] = value
env.APP_REDIRECT_URL = 'https://corpus.test/auth/confirmar'
env.FIREBASE_AUTH_DOMAIN = 'auth.corpus.test'
env.FIREBASE_STORAGE_BUCKET = 'storage.corpus.test'
env.ANDROID_APP_LINKS_SHA256 = Array(32).fill('AB').join(':')
execFileSync(process.execPath, ['scripts/hosting.mjs'], { env, stdio: 'inherit' })
const [entry] = JSON.parse(await readFile('dist/.well-known/assetlinks.json', 'utf8'))
assert.equal(entry.target.package_name, 'com.rafaelcasado.corpus.corpus')
assert.deepEqual(entry.target.sha256_cert_fingerprints, [env.ANDROID_APP_LINKS_SHA256])
