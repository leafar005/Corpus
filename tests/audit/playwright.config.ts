import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import base from '../../playwright.config'

// Runs after the regular browser suite with the same isolated HTTP and WebSocket fixtures.
export default defineConfig({
  ...base,
  testDir: '.',
  outputDir: '../../scratch/audit-persistence',
  webServer: {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    command: 'node node_modules/vite/bin/vite.js preview --mode fixture --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
  },
})
