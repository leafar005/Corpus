// Real multi-connection checks. Always initialize our own loopback-only cluster.
import { spawnSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { strictEqual as equal } from 'node:assert'
import console from 'node:console'
import process from 'node:process'
import { schema, read } from './schema.mjs'

const bin = process.env.CORPUS_PG_BIN || ''
const port = 54000 + Math.floor(Math.random()*8000)
const secret = randomUUID()
const root = resolve('scratch','postgres')
mkdirSync(root, { recursive:true })
const dir = mkdtempSync(join(root, 'race-'))
const options = { windowsHide: true, encoding: 'utf8' }
function ctl(name, args, input) {
  const cmd = join(bin, name + (process.platform === 'win32' ? '.exe' : ''))
  const result = spawnSync(cmd, args, {
    ...options, input, timeout: 60000, stdio: args.includes('start') ? 'ignore' : 'pipe',
  })
  if (result.status !== 0) throw new Error(result.error?.message || result.stderr?.slice(-500) || name+' failed')
}
const args = ['-X','-qAt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',String(port),'-U','postgres','-d','postgres']
function sql(input) {
  return new Promise((ok,fail) => {
    const child = spawn('psql', args, { ...options, env: { ...process.env, PGPASSWORD:secret, PGCLIENTENCODING:'UTF8' } })
    let result = '', error = ''
    child.stdout.on('data', chunk => { result += chunk })
    child.stderr.on('data', chunk => { error += chunk })
    child.on('error', fail)
    child.on('close', code => code === 0 ? ok(result.trim()) :
      fail(new Error(error.split('\n').find(line => line.includes('ERROR')) ?? 'psql failed')))
    child.stdin.on('error', () => { /* collect the database error on close */ })
    child.stdin.end(input)
  })
}
const pwfile = dir + '.init'
writeFileSync(pwfile, secret+'\n', { flag:'wx', mode:0o600 })
try {
  ctl('initdb', ['-D',dir,'--no-locale','--encoding=UTF8','-U','postgres','--auth=scram-sha-256','--pwfile='+pwfile])
} finally {
  unlinkSync(pwfile)
}
const serverArgs = '-h 127.0.0.1 -p ' + port + (process.platform === 'win32' ? '' : ' -k .')
ctl('pg_ctl', ['-D',dir,'-l',join(dir,'server.log'),'-o',serverArgs,'-w','start'])
try {
  const older = randomUUID()
  let scripts = ''
  let upgrade = ''
  for await (const [file,script] of schema()) {
    if (upgrade || file === '20261227215213_transactional_library_writes.sql') upgrade += script+'\n'
    else scripts += script+'\n'
  }
  await sql(scripts)
  await sql(`insert into auth.users(id) values ('${older}');
    insert into users(id,username) values ('${older}','before_upgrade');
    insert into games(igdb_id,title) values (554,'Legacy');
    insert into reviews(user_id,game_id,status,created_at,play_time_hours) values ('${older}',554,'playing','2025-01-01',5);
    insert into reviews(user_id,game_id,status,created_at,played_until,play_time_hours)
      values ('${older}',554,'beaten','2025-02-01','2024-01-01',12.5);
    update user_games set steam_owned=true,steam_playtime_minutes=555 where game_id=554;`)
  equal(await sql('select status from user_games where game_id=554'), 'playing')
  const events = await sql('select count(*) from activity_feed')
  await sql(upgrade)
  const repair = await read('supabase/maintenance/reconcile_library.sql')
  await sql(`begin; set local corpus.reconcile_owner='${older}'; ${repair} ${repair} commit;`)
  equal(await sql('select status,play_time_hours,steam_playtime_minutes from user_games where game_id=554'), 'beaten|12.5|555')
  equal(await sql('select count(*) from activity_feed'), events)
  console.log('PASS upgrade and repeat reconciliation without publishing activity')
  const owner = randomUUID()
  const actor = `begin; set local role authenticated; set local request.jwt.claim.sub='${owner}';`
  await sql(`insert into auth.users(id,raw_user_meta_data) values ('${owner}','{"username":"qa_race"}');
    insert into public.games(igdb_id,title) values(555,'Concurrent');`)
  const race = task => Promise.all(Array.from({ length: 8 }, () => sql(actor+task()+'; select pg_sleep(0.1); commit;')))
  const results = await race(() => `select import_library_batch('${owner}',
    '[{"review":{"user_id":"${owner}","game_id":555,"id":"${randomUUID()}","status":"playing"}}]')`)
  equal(results.filter(x => x==='1').length,1)
  equal(await sql('select count(*) from reviews where game_id=555'), '1')
  equal(await sql('select count(*) from activity_feed where game_id=555'), '0')
  const stamp = await sql('select updated_at from reviews where game_id=555')
  const id = await sql('select id from reviews where game_id=555')
  const edits = await race(() => `select edit_library_review('${owner}',555,'${id}','${stamp}','{"comment":"${randomUUID()}"}')`)
  equal(edits.filter(result => result==='t').length,1)
  equal(edits.filter(result => result==='f').length,7)
  console.log('PASS PostgreSQL, 8 simultaneous imports and 8 edits, one commit per operation')
} finally {
  ctl('pg_ctl', ['-D',dir,'-m','fast','-w','stop'])
}
