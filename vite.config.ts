import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync, existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import { loadEnv } from 'vite'
import { fileURLToPath } from 'node:url'
import process from 'node:process'
import fixture from './tests/fixtures/config.json'

function androidTarget(mode: string) {
  return mode === 'android' || mode === 'android-fixture'
}

function publicConfig(mode: string) {
  const root = fileURLToPath(new URL('.', import.meta.url))
  const mocked = mode === 'fixture' || mode === 'android-fixture' || mode === 'test'
  const hosting = mode === 'hosting'
  const env: Record<string, string> = mocked ? fixture : hosting ? {} : loadEnv(mode, root, 'VITE_')
  const legacyFile = fileURLToPath(new URL('./.env.json', import.meta.url))
  const legacy = !mocked && !hosting && existsSync(legacyFile) ? JSON.parse(readFileSync(legacyFile, 'utf8')) : {}
  if (mode === 'android' && !env.VITE_SUPABASE_URL && !env.VITE_SUPABASE_ANON_KEY) {
    env.VITE_SUPABASE_URL = legacy.SUPABASE_URL
    env.VITE_SUPABASE_ANON_KEY = legacy.SUPABASE_ANON_KEY
  }
  if (mode === 'android' && !env.VITE_SUPABASE_URL)
    throw new Error('Configura Supabase para el APK o usa --fixture en las pruebas.')
  const fields = [
    'API_KEY',
    'AUTH_DOMAIN',
    'PROJECT_ID',
    'STORAGE_BUCKET',
    'MESSAGING_SENDER_ID',
    'APP_ID',
    'VAPID_KEY',
  ]
  if (hosting) {
    // Keep existing Vercel variable names. Only public fields cross this boundary.
    const required = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', ...fields.map((key) => 'FIREBASE_' + key)]
    for (const name of [...required, 'APP_REDIRECT_URL']) {
      env['VITE_' + name] = (process.env['VITE_' + name] || process.env[name] || '').trim()
    }
    const missing = required.filter((name) => !env['VITE_' + name])
    if (missing.length) throw new Error('Faltan variables públicas para el despliegue. ' + missing.join(', '))
    for (const address of [env.VITE_SUPABASE_URL, env.VITE_APP_REDIRECT_URL]) {
      if (address && new URL(address).protocol !== 'https:') throw new Error('El despliegue requiere HTTPS.')
    }
  }
  const custom = fields.some((key) => !!env['VITE_FIREBASE_' + key])
  const config = fields.map((key) =>
    custom
      ? env['VITE_FIREBASE_' + key]
      : legacy.SUPABASE_URL === env.VITE_SUPABASE_URL
        ? legacy['FIREBASE_' + key]
        : undefined,
  )
  const [apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId, vapidKey] = config
  const messaging =
    apiKey && projectId && messagingSenderId && appId && vapidKey
      ? { apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId, vapidKey }
      : null
  if (custom && !messaging)
    throw new Error('Falta parte de la configuración pública VITE_FIREBASE_* en .env.local.')
  const url = env.VITE_SUPABASE_URL ?? ''
  const key = env.VITE_SUPABASE_ANON_KEY ?? ''
  if (Boolean(url) !== Boolean(key))
    throw new Error('Completa VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env.local.')
  if (url) new URL(url)
  if (key && !key.startsWith('sb_publishable_')) {
    let role: unknown
    try {
      role = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString()).role
    } catch {
      /* Clave no válida. */
    }
    if (role !== 'anon') throw new Error('La clave web de Supabase debe ser pública (publishable o anon).')
  }
  return {
    'import.meta.env.VITE_FIREBASE_CONFIG': JSON.stringify(messaging),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(key),
    'import.meta.env.VITE_APP_REDIRECT_URL': JSON.stringify(
      mode === 'android'
        ? 'https://corpus-games.vercel.app/auth/confirmar'
        : env.VITE_APP_REDIRECT_URL || 'https://corpus-games.vercel.app',
    ),
  }
}

function appleStartupImages(): Plugin {
  // CSS screen size and pixel ratio. Let Safari pick one image without
  // preloading the other sizes or adding them to the offline cache.
  const screens = [
    [1032, 1376, 2], [1024, 1366, 2], [834, 1210, 2], [834, 1194, 2],
    [834, 1112, 2], [768, 1024, 2], [820, 1180, 2], [810, 1080, 2], [744, 1133, 2],
    [440, 956, 3], [402, 874, 3], [420, 912, 3], [430, 932, 3], [393, 852, 3],
    [390, 844, 3], [428, 926, 3], [360, 780, 3], [414, 896, 3], [375, 812, 3],
    [414, 896, 2], [414, 736, 3], [375, 667, 2], [320, 568, 2],
  ] as const
  return {
    name: 'corpus-apple-startup-images',
    transformIndexHtml: {
      order: 'pre',
      handler: () => screens.flatMap(([w, h, ratio]) => ['portrait', 'landscape'].map(orientation => {
        const pixels = orientation === 'portrait' ? [w * ratio, h * ratio] : [h * ratio, w * ratio]
        return {
          tag: 'link',
          attrs: {
            rel: 'apple-touch-startup-image',
            href: '/assets/splash/apple-splash-' + pixels.join('-') + '.png',
            media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: ${orientation})`,
          },
        }
      })),
    },
  }
}

function inlineEntryCss(): Plugin {
  let entryJs: string | undefined
  let inlined: string[] = []
  return {
    name: 'corpus-inline-entry-css',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlAsset = bundle['index.html']
      if (!htmlAsset || htmlAsset.type !== 'asset' || typeof htmlAsset.source !== 'string') return
      entryJs = Object.values(bundle).find((item) => item.type === 'chunk' && item.isEntry)?.fileName
      inlined = []
      htmlAsset.source = htmlAsset.source.replace(
        /<link rel="stylesheet"[^>]+href="\/(assets\/index-[\w-]+\.css)"[^>]*>/g,
        (tag, path: string) => {
          const cssAsset = bundle[path]
          if (!cssAsset || cssAsset.type !== 'asset') return tag
          const css =
            typeof cssAsset.source === 'string'
              ? cssAsset.source
              : Buffer.from(cssAsset.source).toString('utf8')
          if (css.includes('</style')) return tag
          delete bundle[path]
          inlined.push(path)
          return `<style>${css.trim()}</style>`
        },
      )
    },
    writeBundle(options) {
      if (!entryJs || !inlined.length || !options.dir) return
      const assetsDir = join(options.dir, 'assets')
      if (!existsSync(assetsDir)) return
      for (const file of readdirSync(assetsDir)) {
        if (!file.endsWith('.js')) continue
        const full = join(assetsDir, file)
        let code = readFileSync(full, 'utf8')
        let changed = false
        for (const path of inlined) {
          if (code.includes(path)) {
            code = code.replaceAll(path, entryJs)
            changed = true
          }
        }
        if (changed) writeFileSync(full, code)
      }
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    !androidTarget(mode) && appleStartupImages(),
    inlineEntryCss(),
    !androidTarget(mode) &&
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src/platform',
        filename: 'firebase-messaging-sw.ts',
        manifest: false,
        injectRegister: false,
        includeManifestIcons: false,
        injectManifest: {
          globPatterns: [
            'index.html',
            'manifest.webmanifest',
            'icons/Icon-192.png',
            'assets/index-*.js',
            'assets/favicon-*.png',
            'assets/logo_full_light-*.png',
          ],
          rollupFormat: 'iife',
        },
      }),
  ],
  define: publicConfig(mode),
  envPrefix: [],
  envDir: false,
  server: {
    fs: {
      deny: [
        '.env',
        '.env.*',
        '**/.git/**',
        '**/secrets/**',
        '**/.aws/**',
        '**/.codex/**',
        '**/*.{pem,crt,p12,jks,keystore}',
        '**/key.properties',
        '**/google-services.json',
        '**/GoogleService-Info.plist',
        '**/firebase-config.js',
        '**/build/**',
        '**/scratch/**',
      ],
    },
  },
  build: { target: ['es2022', 'safari16.4'], outDir: mode === 'fixture' ? 'scratch/web-fixture' : 'dist' },
  test: { include: ['tests/unit/**/*.test.ts'] },
}))
