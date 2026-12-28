import { readFile, readdir } from 'node:fs/promises'

export const read = async (path) => (await readFile(path, 'utf8')).replace(/^\uFEFF/, '').replaceAll('\r', '')

// PGlite has neither pg_cron nor outgoing webhooks. Keep those exclusions tied to the
// specific baseline files so a new migration never disappears from the tests by accident.
const excluded = new Set([
  '20260730000003_steam_presence_cron.sql',
  '20260804000001_bundle_expiry_cron.sql',
  '20260831000000_fix_sync_bundles_cron.sql',
  '20261113000001_secure_fetch_stash_feed_cron.sql',
])
async function migration(file) {
  let sql = (await read('supabase/migrations/' + file)).replace(/^\\.*$/gm, '')
  if (file === '20260728000000_baseline.sql')
    sql =
      sql.replace('CREATE SCHEMA public;', '').replace('SET transaction_timeout = 0;', '') +
      '\nRESET ALL; SET search_path=public,extensions; SET row_security=on;'
  if (file === '20260728000001_production_sync.sql')
    sql = sql
      .replace(/^select cron\.schedule\([\s\S]*?^\);/gim, '')
      .replace(/^CREATE EXTENSION IF NOT EXISTS pg_(cron|net);$/gm, '')
  if (file === '20261124164405_harden_security_definer_rpc_and_search_path.sql')
    sql = sql.replace(/^ALTER FUNCTION public\.webhook_notify_(friend_activity|comment)\(\).*$/gm, '')
  return sql
}

export async function* schema() {
  yield ['setup', await read('tests/sql/setup.sql')]
  const files = (await readdir('supabase/migrations')).filter(f => f.endsWith('.sql') && !excluded.has(f)).sort()
  for (const file of files) yield [file, await migration(file)]
}
