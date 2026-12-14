import { defineConfig } from '@playwright/test'
import process from 'node:process'
import base from '../../playwright.config'

export default defineConfig({
  ...base,
  use: { ...base.use, trace: 'off' },
  outputDir: 'scratch/performance-results',
  testDir: '.',
  workers: 1,
  timeout: 90000,
  webServer: {
    cwd: process.cwd(),
    command: 'node node_modules/vite/bin/vite.js preview --mode fixture --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
  },
})
