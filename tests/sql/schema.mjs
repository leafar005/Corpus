import { readFile, readdir } from 'node:fs/promises'

export const read = async (path) => (await readFile(path, 'utf8')).replace(/^\uFEFF/, '').replaceAll('\r', '')

async function migration(file) {
  let sql = await read('supabase/migrations/' + file)
  // PGlite has no outbound network. edge.sql provides local cron, Vault and pg_net doubles.
  if (file === '20260728000001_production_sync.sql')
    sql = sql.replace(/^CREATE EXTENSION IF NOT EXISTS pg_(cron|net);$/gm, '')
  return sql
}

export async function* schema() {
  yield ['setup', await read('tests/sql/setup.sql')]
  const files = (await readdir('supabase/migrations')).filter(f => f.endsWith('.sql')).sort()
  for (const file of files) yield [file, await migration(file)]
}
