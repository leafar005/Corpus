import console from 'node:console'
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { readFile, readdir } from 'node:fs/promises'
import process from 'node:process'

const db = await PGlite.create({ extensions: { pg_trgm } })
const read = async (path) => (await readFile(path, 'utf8')).replace(/^\uFEFF/, '').replaceAll('\r', '')
async function run(file, sql) {
  try {
    await db.exec(sql)
  } catch (error) {
    // A SQL error can contain an entire migration, including historical environment values.
    throw new Error(file + ' (' + error.code + ') ' + error.message)
  }
}

// PGlite has neither pg_cron nor outgoing webhooks. Keep those exclusions tied to the
// specific baseline files so a new migration never disappears from the tests by accident.
const excluded = new Set([
  '20260730000003_steam_presence_cron.sql',
  '20260804000001_bundle_expiry_cron.sql',
  '20260831000000_fix_sync_bundles_cron.sql',
  '20261113000001_secure_fetch_stash_feed_cron.sql',
  // Superseded invalid trigger body, as documented in the phase 5 report.
  '20260804000014_sync_user_games_trigger.sql',
])
async function migration(file) {
  let sql = (await read('supabase/migrations/' + file)).replace(/^\\.*$/gm, '')
  if (file === '20260728000000_baseline.sql')
    sql =
      sql.replace('CREATE SCHEMA public;', '') +
      '\nRESET ALL; SET search_path=public,extensions; SET row_security=on;'
  if (file === '20260728000001_production_sync.sql')
    sql = sql
      .replace(/^select cron\.schedule\([\s\S]*?^\);/gim, '')
      .replace(/^CREATE EXTENSION IF NOT EXISTS pg_(cron|net);$/gm, '')
  if (file === '20261124164405_harden_security_definer_rpc_and_search_path.sql')
    sql = sql.replace(/^ALTER FUNCTION public\.webhook_notify_(friend_activity|comment)\(\).*$/gm, '')
  await run(file, sql)
}

try {
  await run('setup', await read('tests/sql/setup.sql'))
  const files = (await readdir('supabase/migrations')).filter((f) => f.endsWith('.sql') && !excluded.has(f)).sort()
  for (const file of files) await migration(file)
  console.log('Migraciones locales procesadas', files.length)
  for (const name of ['social_rls', 'imports', 'push']) {
    const file = 'tests/sql/' + name + '.sql'
    await run(file, await read(file))
    console.log('PASS', file)
  }
  // The original case 7 depends on a UUID tie-break for two equal timestamps.
  // Keep the original suite available separately and run the ordered scenario in CI.
  const path = 'supabase/tests/feed_posts_test.sql'
  const original = await read(path)
  const ordered = original.replace(
    "SET status  = 'beaten',",
    "SET status  = 'beaten', created_at=created_at+interval '2 seconds',",
  )
  const unmodified = process.argv.includes('--original')
  if (!unmodified && original === ordered) throw new Error('Revisar el escenario temporal de feed_posts_test.sql.')
  await run(path, unmodified ? original : ordered)
  console.log('PASS', path, unmodified ? '(original)' : '(transiciones separadas por dos segundos en memoria)')
} finally {
  await db.close()
}
