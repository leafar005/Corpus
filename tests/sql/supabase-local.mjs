// Feed the status of an empty disposable Supabase CLI project on stdin.
// No .env file, remote project or service key is used.
import { createClient } from '@supabase/supabase-js'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { deepStrictEqual as equal, ok } from 'node:assert'
import { setTimeout as wait } from 'node:timers/promises'
import process from 'node:process'
import console from 'node:console'
import { URL } from 'node:url'
import { schema } from './schema.mjs'

let input = ''
for await (const chunk of process.stdin) input += chunk
const config = JSON.parse(input)
const api = new URL(config.API_URL)
const db = new URL(config.DB_URL)
for (const url of [api,db]) ok(['localhost','127.0.0.1'].includes(url.hostname))
equal(api.protocol, 'http:')
equal(db.pathname, '/postgres')
function localSql(source) {
  const result = spawnSync('psql', ['-XqAt','-v','ON_ERROR_STOP=1','-h',db.hostname,'-p',db.port,
    '-U',db.username,'-d','postgres'], {
    env: { PATH: process.env.PATH, PGPASSWORD: decodeURIComponent(db.password) },
    input: source, encoding: 'utf8',
  })
  if (result.status !== 0) throw new Error(result.stderr?.split('\n').find(line => line.includes('ERROR')) ?? 'psql')
  return result.stdout.trim()
}
equal(localSql("select to_regclass('public.users') is null and not exists(select from auth.users)"), 't')
let ddl = ''
for await (const [file,script] of schema()) if (file !== 'setup') ddl += script+'\n'
localSql(ddl+"\nnotify pgrst,'reload schema';")
const client = createClient(api.origin,config.ANON_KEY ?? config.PUBLISHABLE_KEY, {
  auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false },
})
for (let retry=0;retry<30;retry++) {
  if (!(await client.from('users').select('id').limit(1)).error) break
  await wait(500)
}
const signup = await client.auth.signUp({
  email:'qa-'+randomUUID()+'@example.com', password:randomUUID(),
  options:{ data:{ username:'qa_http' } },
})
ok(signup.data.session, 'Local Auth did not open a session')
const owner = signup.data.session.user.id
const rpc = async (fn,params) => (await client.rpc(fn,{ p_owner:owner,...params }).throwOnError()).data
const profile = await client.from('users').select('username').eq('id',owner).single().throwOnError()
equal(profile.data.username,'qa_http')
ok((await client.from('games').insert({ igdb_id:555,title:'QA' })).error)
localSql("insert into public.games(igdb_id,title) values(555,'QA')")
const review = { id:randomUUID(),user_id:owner,game_id:555,status:'beaten',play_time_hours:3 }
const insert = id => rpc('import_library_batch',{ p_items:[{ review:{ ...review,id } }] })
equal(await insert(review.id),1)
equal(await insert(review.id),1)
equal(await insert(randomUUID()),0)
equal((await client.from('activity_feed').select('id').eq('review_id',review.id).throwOnError()).data,[])
const bucket = 'user_uploads'
const path = owner+'/'+randomUUID()+'.png'
const media = p_upload => rpc('track_library_media',{ p_bucket:bucket,p_paths:[path],p_upload })
const files = client.storage.from(bucket)
await media(true)
const upload = await files.upload(path,await readFile('public/icons/Icon-192.png'),{ contentType:'image/png' })
ok(!upload.error, 'Storage upload')
const url = files.getPublicUrl(path).data.publicUrl
const snapshot = () => client.from('reviews').select('id,updated_at').eq('id',review.id).single().throwOnError()
const initial = await snapshot()
equal(await rpc('edit_library_review',{ p_game:555,p_id:review.id,p_version:initial.data.updated_at,p_changes:{ image_urls:[url] } }),true)
const saved = await snapshot()
equal(await media(false),[])
ok(!(await files.download(path)).error)
// Auth y Storage reales del proyecto efímero. Mantener el ID de objeto anterior
// no debe convertirlo en una URL de descarga pública.
const peer = createClient(api.origin,config.ANON_KEY ?? config.PUBLISHABLE_KEY, {
  auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false },
})
const outside = peer.storage.from(bucket)
ok((await outside.download(path)).error)
const publicRead = await globalThis.fetch(url)
ok(!publicRead.ok)
const peerSignup = await peer.auth.signUp({ email:'peer-'+randomUUID()+'@example.com', password:randomUUID() })
const other = peerSignup.data.session.user.id
const pair = { requester_id:owner, addressee_id:other }
const visible = async () => (await peer.from('reviews').select('id').eq('id',review.id).throwOnError()).data
equal(await visible(),[])
ok((await outside.download(path)).error)
equal((await peer.from('member_directory').select('id').eq('id',owner).throwOnError()).data,[{id:owner}])
await client.from('friendships').insert({ ...pair,status:'pending' }).throwOnError()
await peer.from('friendships').update({ status:'accepted' }).match(pair).throwOnError()
equal(await visible(),[{id:review.id}])
ok(!(await outside.download(path)).error)
await peer.from('friendships').delete().match(pair).throwOnError()
equal(await visible(),[])
ok((await outside.download(path)).error)
await peer.auth.signOut()
await rpc('remove_library_reviews',{ p_game:555,p_expected:[saved.data],p_all:true })
equal((await client.from('user_games').select('game_id').eq('user_id',owner).throwOnError()).data,[])
equal(await media(false),[path])
ok(!(await files.remove([path])).error)
equal((await files.list(owner)).data,[])
await client.auth.signOut()
console.log('PASS local Auth, PostgREST, library RPCs and Storage')
