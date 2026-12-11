import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import { fileURLToPath } from 'node:url'
import fixture from './tests/fixtures/config.json'

function publicConfig(mode: string) {
  const root = fileURLToPath(new URL('.', import.meta.url))
  const env = mode === 'fixture' || mode === 'test' ? fixture : loadEnv(mode, root, 'VITE_')
  const url = env.VITE_SUPABASE_URL ?? ''
  const key = env.VITE_SUPABASE_ANON_KEY ?? ''
  if (Boolean(url) !== Boolean(key)) throw new Error('Completa VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env.local.')
  if (url) new URL(url)
  if (key && !key.startsWith('sb_publishable_')) {
    let role: unknown
    try { role = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString()).role } catch { /* Clave no válida. */ }
    if (role !== 'anon') throw new Error('La clave web de Supabase debe ser pública (publishable o anon).')
  }
  return {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(key),
    'import.meta.env.VITE_APP_REDIRECT_URL': JSON.stringify(env.VITE_APP_REDIRECT_URL || 'https://corpus-games.vercel.app'),
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  define: publicConfig(mode),
  envPrefix: [],
  envDir: false,
  server: {
    fs: {
      deny: ['.env', '.env.*', '**/.git/**', '**/secrets/**', '**/.aws/**', '**/.codex/**',
        '**/*.{pem,crt,p12,jks,keystore}', '**/key.properties', '**/google-services.json',
        '**/GoogleService-Info.plist', '**/firebase-config.js', '**/build/**', '**/scratch/**'],
    },
  },
  build: { target: ['es2022', 'safari16.4'], outDir: mode === 'fixture' ? 'scratch/web-fixture' : 'dist' },
  test: { include: ['tests/unit/**/*.test.ts'] },
}))
