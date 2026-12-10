import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  envDir: false,
  server: {
    fs: {
      deny: ['.env', '.env.*', '**/.git/**', '**/secrets/**', '**/.aws/**', '**/.codex/**',
        '**/*.{pem,crt,p12,jks,keystore}', '**/key.properties', '**/google-services.json',
        '**/GoogleService-Info.plist', '**/firebase-config.js', '**/build/**', '**/scratch/**'],
    },
  },
  build: { target: ['es2022', 'safari16.4'] },
  test: { include: ['tests/unit/**/*.test.ts'] },
})
