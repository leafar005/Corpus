// Opt-in via npm run test:sql -- --audit. Only receives the in-memory PGlite instance.
import console from 'node:console'
import { randomUUID } from 'node:crypto'
import { deepStrictEqual as equal, ok } from 'node:assert'

export async function auditPersistence(db) {
  const a = randomUUID(), b = randomUUID(), r = randomUUID()
  const actor = (id) => "SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub','" + id + "',true);"
  const exec = (sql) => db.exec(sql)
  const rows = async (sql) => (await db.query(sql)).rows
  const value = async (sql) => Object.values((await rows(sql))[0] ?? {})[0]
  const count = (table) => value('select count(*)::int from ' + table)
  const seed = `
    INSERT INTO auth.users(id,email,raw_user_meta_data)
      VALUES ('${a}','a@corpus.test','{"username":"qa_a"}'), ('${b}','b@corpus.test','{"username":"qa_b"}');
    INSERT INTO public.users(id,username) VALUES ('${a}','qa_a'), ('${b}','qa_b') ON CONFLICT DO NOTHING;
    INSERT INTO public.games(igdb_id,title) SELECT i,'QA '||i FROM generate_series(910001,910050) i;
    ${actor(a)}`
  const review = `insert into reviews (id,user_id,game_id,status,rating,play_time_hours,comment)
    values ('${r}','${a}',910001,'playing',8.5,12.5,'Inicial')`
  const where = `where user_id='${a}' and game_id=910001`
  const edit = changes => `select edit_library_review(user_id,game_id,id,updated_at,${changes}) from reviews ${where}`
  const remove = (filter='') => `select remove_library_reviews('${a}',910001,
    (select jsonb_agg(jsonb_build_object('id',id,'updated_at',updated_at)) from reviews ${where} ${filter}),false)`
  let passed = 0
  const failed = []
  async function check(name, run, setup = seed) {
    await exec('begin')
    try {
      await exec(setup)
      await run()
      console.log('PASS', name)
      passed++
    } catch (e) {
      failed.push(name)
      console.log('FAIL', name, e.code, e.message.replaceAll('\n', ' ').slice(0, 250))
    } finally {
      await exec('rollback')
    }
  }

  await check('A01 perfil tras alta Auth', async () => {
    equal(await value(`select username from public.users where id='${a}'`), 'qa_a')
  }, `insert into auth.users(id,email,raw_user_meta_data) values ('${a}','a@corpus.test','{"username":"qa_a"}');`)
  await check('A02 creación de perfil por el cliente si falta', async () => {
    await exec(`insert into public.users(id,username) values ('${a}','qa_a')`)
    equal(await count('public.users'), 1)
  }, `insert into auth.users(id,email) values ('${a}','a@corpus.test');
      delete from public.users where id='${a}'; ${actor(a)}`)
  await check('A03 perfil, ajustes parciales y segunda cuenta', async () => {
    await exec(`
      update users set display_name='Ñ 🎮',bio='Texto',platforms='["PC"]' where id='${a}';
      insert into user_settings(user_id,theme_mode) values ('${a}','dark');
      insert into user_settings(user_id,localize_links) values ('${a}',false)
        on conflict(user_id) do update set localize_links=excluded.localize_links;`)
    equal(await value(`select display_name from users where id='${a}'`),'Ñ 🎮')
    equal(await count("user_settings where theme_mode='dark' and not localize_links"),1)
    await exec(actor(b))
    equal(await count('user_settings'),0)
  })
  await check('B01 36 transiciones de estado', async () => {
    const states = ['wishlist','to_play','playing','beaten','on_hold','abandoned']
    let game = 910000
    for (const from of states) for (const to of states) {
      game++
      await exec(`insert into reviews(user_id,game_id,status) values ('${a}',${game},'${from}');
        select edit_library_review(user_id,game_id,id,updated_at,
          jsonb_build_object('status','${to}','created_at',created_at+interval '2 seconds'))
          from reviews where game_id=${game};`)
      equal(await value(`select status::text from user_games where game_id=${game}`), to)
    }
    equal(await count('user_games'),36)
    equal(await count('reviews'),36)
  })
  await check('B02 horas manuales sincronizadas', async () => {
    await exec(review)
    equal(await value('select play_time_hours::float8 from user_games '+where),12.5)
  })
  await check('B03 última por creación aunque el diario sea anterior', async () => {
    await exec(`${review}; ${edit(`'{"created_at":"2025-01-02"}'`)};
      insert into reviews(user_id,game_id,status,created_at,played_until,rating)
      values ('${a}',910001,'beaten','2025-02-02','2023-01-01',9);`)
    equal(await value('select status::text from user_games '+where),'beaten')
  })
  await check('B04 dos editores con la misma versión inicial', async () => {
    await exec(review)
    const stamp = await value('select updated_at::text from reviews '+where)
    const patch = (comment) => value(`select edit_library_review('${a}',910001,'${r}','${stamp}','{"comment":"${comment}"}')`)
    equal(await patch('A'),true)
    equal(await patch('B'),false)
  })
  await check('B05 interrupción entre quitar última reseña y quitar juego', async () => {
    await exec(review+'; '+remove())
    equal(await count('user_games '+where),0)
  })
  await check('B06 borrado completo y vuelta a la reseña previa', async () => {
    await exec(`${review}; insert into reviews(user_id,game_id,status,created_at)
      values ('${a}',910001,'abandoned',now()+interval '10 seconds');
      ${remove("and status='abandoned'")};`)
    equal(await value('select status::text from user_games '+where),'playing')
    await exec(remove())
    for (const table of ['reviews','user_games','activity_feed']) equal(await count(table+' '+where),0)
  })
  await check('B07 lotes, conflicto ignorado y XP', async () => {
    const before = await value(`select xp from users where id='${a}'`)
    const insert = `insert into reviews(user_id,game_id,status)
      select '${a}',i,'playing' from generate_series(910001,910025) i`
    await exec(insert)
    equal(await count('user_games'),25)
    ok(await value(`select xp from users where id='${a}'`) > before)
    await rejected(`insert into games(igdb_id,title) values (910001,'Otra') on conflict(igdb_id) do nothing`,'42501')
    equal(await value('select title from games where igdb_id=910001'),'QA 910001')
  })
  await check('B08 foto y compañeros se conservan al editar', async () => {
    await exec(`${review}; ${edit(`'{"image_urls":["qa.png"],"partner_ids":["${b}"]}'`)};
      ${edit(`'{"rating":9}'`)};`)
    equal(await value('select image_urls[1] from reviews '+where),'qa.png')
    equal(await value('select partner_ids[1] from user_games '+where),b)
  })
  const cover = 'https://images.igdb.com/igdb/image/upload/t_cover_big/qa.jpg'
  const batch = (id = r) => `select import_library_batch('${a}','[{"review":{"user_id":"${a}","id":"${id}","game_id":910001,"status":"beaten","play_time_hours":3},"cover":"${cover}"}]')`
  await check('C01 importación sin actividad visible y reintento', async () => {
    equal(await value(batch()),1)
    equal(await value(batch()),1)
    equal(await value(batch(randomUUID())),0)
    equal(await count('reviews '+where),1)
    equal(await count('activity_feed '+where),0)
    equal(await count('feed_posts'),0)
    await exec(`insert into reviews(user_id,game_id,status) values ('${a}',910002,'playing')`)
    equal(await count('activity_feed where game_id=910002'),1)
  })
  await check('C02 se ignora la portada recibida del cliente', async () => {
    await exec(batch())
    equal(await value('select cover_url from games where igdb_id=910001'),null)
  })
  await check('D01 grupos, duplicados, orden, nota y cascada', async () => {
    await exec(`insert into game_groups(id,user_id,name,is_ranked) values ('${r}','${a}','QA',true);
      insert into game_group_items(group_id,game_id,sort_order) values ('${r}',910001,0), ('${r}',910002,1);
      insert into game_group_items(group_id,game_id,sort_order) values ('${r}',910001,5)
        on conflict(group_id,game_id) do nothing;
      update game_group_items set note='QA' where game_id=910001;
      insert into game_group_items(id,group_id,game_id,sort_order)
        select id,group_id,game_id,1-sort_order from game_group_items where group_id='${r}'
        on conflict(id) do update set sort_order=excluded.sort_order;`)
    equal(await count('game_group_items'),2)
    equal(await value("select sort_order from game_group_items where note='QA'"),1)
    await exec(`delete from game_groups where id='${r}'`)
    equal(await count('game_group_items'),0)
  })
  await check('D02 dos ediciones, quitar una y sustituir puesto', async () => {
    await exec(`insert into user_game_platforms(user_id,game_id,platform_name)
      values ('${a}',910001,'PS2'),('${a}',910001,'PS3'),('${a}',910001,'PS3') on conflict do nothing;
      delete from user_game_platforms where platform_name='PS2';
      insert into hall_of_fame(user_id,pin_order,game_id) values ('${a}',3,910001);
      insert into hall_of_fame(user_id,pin_order,game_id) values ('${a}',3,910002)
        on conflict(user_id,pin_order) do update set game_id=excluded.game_id;`)
    equal(await count('user_game_platforms'),1)
    equal(await value('select game_id from hall_of_fame'),910002)
  })
  await check('D03 retirar juego quita el puesto y conserva la edición física', async () => {
    await exec(`${review};${edit(`'{"status":"beaten"}'`)};
      insert into hall_of_fame(user_id,pin_order,game_id) values ('${a}',1,910001);
      insert into user_game_platforms(user_id,game_id,platform_name) values ('${a}',910001,'PC');
      ${remove()};`)
    equal([await count('hall_of_fame'),await count('user_game_platforms')],[0,1])
  })
  await check('E01 rechazo, cancelación, aceptación y retirada', async () => {
    const request = `insert into friendships(requester_id,addressee_id,status) values ('${a}','${b}','pending');`
    await exec(`${request} delete from friendships; ${request} ${actor(b)} delete from friendships;
       ${actor(a)} ${request} ${actor(b)} update friendships set status='accepted';`)
    equal(await count("friendships where status='accepted'"),1)
    await exec('delete from friendships')
    equal(await count('friendships'),0)
  })
  await check('E02 respuestas con foto tras borrar el padre', async () => {
    await exec(review)
    const post = await value(`select post_id from activity_feed where review_id='${r}' limit 1`)
    await exec(`insert into review_comments(id,user_id,post_id,content) values ('${r}','${a}','${post}','Padre');
      insert into review_comments(user_id,post_id,parent_comment_id,image_url) values ('${a}','${post}','${r}','qa.png');
      delete from review_comments where id='${r}';`)
    equal(await count('review_comments'),0)
  })
  async function rejected(sql, code = 'P0001') {
    await exec('savepoint before_failure')
    let caught
    try { await exec(sql) } catch (e) { caught = e.code }
    await exec('rollback to before_failure')
    equal(caught, code)
  }
  await check('A04 nombre repetido, mayúsculas y metadatos inválidos', async () => {
    await exec(`reset role;
      insert into auth.users(id,raw_user_meta_data) values
        (gen_random_uuid(),'{"username":"qa_a"}'),(gen_random_uuid(),'{"username":"QA.C"}'),
        (gen_random_uuid(),'{"username":"x"}'),(gen_random_uuid(),null)`)
    equal(await count("users where username='QA.C'"), 1)
    equal(await count("users where username like 'user_%'"), 3)
  })
  await check('B09 retirada contra versión exacta y rollback si hay otra partida', async () => {
    await exec(review)
    const snapshot = await value('select jsonb_agg(jsonb_build_object(\'id\',id,\'updated_at\',updated_at))::text from reviews '+where)
    const drop = (all) => `select remove_library_reviews('${a}',910001,'${snapshot}',${all})`
    await exec(`insert into reviews(user_id,game_id,status) values ('${a}',910001,'beaten')`)
    await rejected(drop(true))
    equal(await count('reviews '+where), 2)
    await exec(drop(false))
    equal(await count('reviews '+where), 1)
    await rejected(drop(false))
    await rejected(`select remove_library_reviews('${b}',910001,'[]',true)`)
    equal(await count('user_games '+where), 1)
  })
  await check('B10 501 partidas y una sola retirada transaccional', async () => {
    await exec(`insert into reviews(user_id,game_id,status) select '${a}',910001,'playing' from generate_series(1,501)`)
    equal(await count('reviews '+where),501)
    await exec(`select remove_library_reviews('${a}',910001,
      (select jsonb_agg(jsonb_build_object('id',id,'updated_at',updated_at)) from reviews ${where}),true)`)
    equal(await count('reviews '+where),0)
    equal(await count('user_games '+where),0)
  })
  await check('C03 error en la segunda fila revierte también portada y primera reseña', async () => {
    await rejected(`select import_library_batch('${a}','[
      {"review":{"id":"${r}","user_id":"${a}","game_id":910001,"status":"playing"},"cover":"${cover}"},
      {"review":{"id":"${randomUUID()}","user_id":"${b}","game_id":910002,"status":"playing"}}]')`)
    equal(await count('reviews '+where),0)
    equal(await count('games where cover_url is not null'),0)
  })
  await check('D04 reordenar no recrea, no sobrescribe nombres y revierte ante baja', async () => {
    const group = randomUUID()
    await exec(`insert into game_groups(id,user_id,name,sort_order) values ('${r}','${a}','Nueva',0),('${group}','${a}','Dos',1)`)
    const reorder = `select reorder_library('${a}',null,'[{"id":"${group}","prior":1},{"id":"${r}","prior":0}]')`
    await exec(`delete from game_groups where id='${group}'`)
    await rejected(reorder)
    equal(await count('game_groups'),1)
    equal(await count("game_groups where sort_order=0 and name='Nueva'"),1)
    await exec(`insert into game_groups(id,user_id,name,sort_order) values ('${group}','${a}','Dos',1);`+reorder)
    equal(await count("game_groups where sort_order=1 and name='Nueva'"),1)
    await rejected(reorder)
    await exec(`insert into game_group_items(id,group_id,game_id,sort_order) values
      ('${group}','${r}',910001,0),('${r}','${r}',910002,1);
      select reorder_library('${a}','${r}','[{"id":"${r}","prior":1},{"id":"${group}","prior":0}]')`)
    equal(await count("game_group_items where sort_order=1 and game_id=910001"),1)
  })
  await check('D05 cambio de ediciones es indivisible y respeta altas ajenas al cambio', async () => {
    const change = (add,remove) => `select change_editions('${a}',910001,'{${add}}','{${remove}}')`
    await exec(change('PC,PS3',''))
    await rejected(change('PS4','PS3,PS2'))
    equal(await count("user_game_platforms where platform_name='PS3'"),1)
    await exec(change('PS4','PS3'))
    equal(await count("user_game_platforms where platform_name in ('PC','PS4')"),2)
  })
  await check('E03 cola de subida, referencia viva, cascada de otra cuenta y reintento', async () => {
    const path = b+'/reply.png'
    const url = 'https://local.test/storage/v1/object/public/user_uploads/'+path
    const track = upload => `select track_library_media('${b}','user_uploads','{${path}}',${upload})`
    await exec(review)
    const post = await value(`select post_id from activity_feed where review_id='${r}' limit 1`)
    await exec(`insert into review_comments(id,user_id,post_id,content) values ('${r}','${a}','${post}','Padre');
      insert into friendships(requester_id,addressee_id) values ('${a}','${b}');`+actor(b)+
      `update friendships set status='accepted' where requester_id='${a}' and addressee_id='${b}'`)
    equal(await value(track(true)),[])
    await exec(`insert into review_comments(user_id,post_id,parent_comment_id,image_url)
      values ('${b}','${post}','${r}','${url}');`)
    equal(await value(track(false)),[])
    const claim = async () => {
      await exec("reset role; update corpus_private.media_cleanup set retry_at=now(); set local role service_role;")
      return rows('select * from public.claim_unused_media()')
    }
    await exec(`reset role; insert into storage.objects(bucket_id,name,owner_id) values ('user_uploads','${path}','${b}')`)
    equal(await claim(),[])
    await exec(actor(a)+`delete from review_comments where id='${r}'`)
    equal(await claim(),[{bucket:'user_uploads',path}])
    equal(await rows('select * from public.claim_unused_media()'),[])
    equal(await claim(),[{bucket:'user_uploads',path}])
    await exec(`reset role; delete from storage.objects where name='${path}'`)
    equal(await claim(),[])
    equal(await value('select current_user'), 'service_role')
  })
  await check('F01 Steam, reenvío del lote, dos trabajos y desvinculación', async () => {
    const second = randomUUID()
    const start = job => `select start_steam_snapshot('${a}','${job}','123',300,'[{"appid":42}]');`
    const page = `select save_steam_page('${r}',0,1,1,0,'{"done":true,"catalogGames":[{"igdb_id":-42,"title":"QA","steam_app_id":42}]}')`
    await rejected(`update users set steam_id='123' where id='${a}'`,'42501')
    await exec(`set local role service_role; update users set steam_id='123' where id='${a}';
      update users set currently_playing_appid=42,currently_playing_name='A',steam_presence_updated_at=now() where id='${a}';
      `+start(r)+start(second)+page)
    await rejected(page)
    equal(await count(`steam_import_pages where job_id='${r}'`),2)
    const save = `select import_library_batch('${a}','[{"review":{"user_id":"${a}","game_id":-42,"id":"${r}","status":"beaten"},
      "steam":{"jobId":"${r}","appId":42,"minutes":555,"imported":"2025-01-01"}}]')`
    await exec(actor(a))
    await rejected(save.replace('-42','-43').replace('"appId":42','"appId":43'))
    equal(await value(save),1)
    equal(await value('select title from games where igdb_id=-42'),'QA')
    equal(await count('user_games where game_id=-42 and steam_playtime_minutes=555 and is_steam_only'),1)
    await rejected(`update users set steam_id=null where id='${a}'`,'42501')
    await exec(`set local role service_role; update users set steam_id=null where id='${a}'; ${actor(a)}`)
    equal(await count(`users where id='${a}' and currently_playing_appid is null and currently_playing_name is null
      and steam_linked_at is null and steam_presence_updated_at is null`),1)
    equal(await count("steam_import_jobs where status='running'"),0)
    await rejected(save)
    await exec('set local role service_role')
    equal(await count('steam_import_pages'),0)
  })
  await check('F02 catálogo parcial de bundles y avisos sin duplicados', async () => {
    const merge = (id,end) => `select * from merge_active_bundles('[{"id":"${id}","title":"QA","store_name":"Test",
      "url":"https://example.test","end_date":"${end}","tiers":[]}]')`
    await exec("set local role service_role")
    equal((await rows(merge('a','2100-01-01'))).length,1)
    equal((await rows(merge('b','2100-01-01'))).length,1)
    equal((await rows(merge('a','2100-01-01'))).length,0)
    equal(await count("active_bundles where id in ('a','b')"),2)
  })
  await check('F03 retirada diferida de un token y conservación del nuevo', async () => {
    await exec(`insert into push_tokens(user_id,token,platform) values ('${a}','old','web'),('${a}','new','web');
      select retire_push_token('${a}',encode(sha256(convert_to('old','UTF8')),'hex'))`)
    equal(await count("push_tokens where token='old'"),0)
    equal(await count("push_tokens where token='new'"),1)
  })
  console.log('Auditoría SQL', passed, 'conformes,', failed.length, 'desviaciones')
  if (failed.length) throw new Error(failed.map(name => name.split(' ')[0]).join(', '))
}
