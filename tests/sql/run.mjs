import console from 'node:console'
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { read, schema } from './schema.mjs'
import process from 'node:process'

const db = await PGlite.create({ extensions: { pg_trgm } })
async function run(file, sql) {
  try {
    await db.exec(sql)
  } catch (error) {
    // A SQL error can contain an entire migration, including historical environment values.
    throw new Error(file + ' (' + error.code + ') ' + error.message)
  }
}

try {
  let processed = 0
  for await (const [file, sql] of schema()) {
    await run(file, sql)
    if (file !== 'setup') processed++
  }
  console.log('Migraciones locales procesadas', processed)
  for (const name of ['erasure', 'edge', 'circle', 'versioned_reviews', 'social_rls', 'imports', 'push']) {
    const file = 'tests/sql/' + name + '.sql'
    await run(file, await read(file))
    console.log('PASS', file)
  }
  const path = 'supabase/tests/feed_posts_test.sql'
  const scenario = await read(path)
  for (let i = 0; i < (process.argv.includes('--audit') ? 30 : 1); i++) await run(path, scenario)
  console.log('PASS', path)
  if (process.argv.includes('--audit')) {
    const { auditPersistence } = await import('./audit-persistence.mjs')
    await auditPersistence(db)
  }
} finally {
  await db.close()
}
