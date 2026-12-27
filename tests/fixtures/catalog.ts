import type { BrowserContext } from '@playwright/test'
import { mockSupabase, first, sessionFor } from './supabase'
import { defaults } from '../../src/data/settingsModel'
import type { Row } from '../../src/features/catalog/model'

export const upcoming = Math.floor(Date.now()/1000) + 60*86400
export const sample = { id:41, name:'Horizonte II', game_type:0, cover:{image_id:'co41'}, summary:'Un mundo por descubrir.',
  first_release_date:upcoming, genres:[{name:'Aventura'}], platforms:[{name:'PC'}], collections:[{id:15,name:'Trilogía Horizonte'}],
  involved_companies:[{company:{id:37,name:'Estudio Norte'},developer:true},{company:{id:81,name:'Editorial Sur'},publisher:true}],
  artworks:[{image_id:'art41'}], screenshots:[{image_id:'sc41'}], videos:[{video_id:'abcdefghijk'}],
  websites:[{url:'https://store.steampowered.com/app/81/'},{url:'javascript:void(0)'}], remakes:[43], version_parent:40 }
const tier = { name:'Nivel oro', games:[sample,{title:'Juego sin identificar',cover_url:null},
  {id:700,igdb_id:null,steam_app_id:700,title:'Steam en oferta'}] }
export async function catalogFixture(context: BrowserContext, signed = false) {
  const account = await mockSupabase(context)
  if (signed) {
    await context.addInitScript(session=>{ if (!localStorage.getItem('sb-supabase-auth-token')) localStorage.setItem('sb-supabase-auth-token',JSON.stringify(session)) },sessionFor(first))
    account.settings.set(first,{...defaults,time_source_pref:'duracionde',wishlist_countdown_style:'full'})
  }
  const state = { calls:[] as { path:string; query:string; params:URLSearchParams; owner?:string; body:Row }[], rate:0, failBundles:false,
    failIGDB:false, emptyPlaying:false, stale:false, staleScores:false, releaseDelay:undefined as Promise<void>|undefined }
  await context.route(/^https:\/\/(images\.igdb\.com|img\.youtube\.com)\//,route=>route.fulfill({ contentType:'image/png',
    body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=','base64') }))
  await context.route(/^https:\/\/supabase\.corpus\.test\/(rest|functions)\/v1\/(?!user_settings)/,async route=>{
    const req = route.request()
    const url = new URL(req.url())
    const body = req.postDataJSON() ?? {}
    if (url.pathname.startsWith('/rest/v1/rpc/') || url.pathname === '/rest/v1/friendships') return route.fallback()
    const path = url.pathname.split('/').at(-1)!
    const raw = req.headers().authorization?.split('.')[1]
    const owner = raw && JSON.parse(Buffer.from(raw,'base64url').toString()).sub
    const params = url.searchParams
    const query = String(body.query || '')
    state.calls.push({path,query,params,owner,body})
    const ok = (json:unknown,status=200)=>route.fulfill({json,status})
    if (path === 'igdb-proxy') {
      if (body.endpoint==='backfill_game') return ok({ok:Boolean(owner),updated:Boolean(owner)},owner ? 200 : 401)
      if (body.endpoint==='game_time_to_beats') return ok([{hastily:36000,normally:72000}])
      if (state.rate>0) { state.rate--; return ok({error:'Rate limit'},429) }
      if (state.failIGDB) return ok({error:'Fixture IGDB'},503)
      if (query.includes('parent_game = 41')) return ok([{...sample,id:43,game_type:8,name:'Horizonte Remake'}])
      const single = /where id = (\d+);/.exec(query)
      if (single) return ok(single[1]==='41' ? [sample] : single[1]==='43' ? [{...sample,id:43,name:'Horizonte Remake'}] : [])
      if (query.includes('"vacio"')) return ok([])
      if (query.includes('"lento"') && state.releaseDelay) { await state.releaseDelay; return ok([{...sample,name:'Resultado antiguo'}]) }
      if (query.includes('offset') && !query.includes(' ~ ') && !query.includes('involved_companies.company =') && !query.includes('collection =') && !query.includes('game_type =')) {
        const offset = Number(/offset (\d+)/.exec(query)?.[1]) || 0
        return ok(Array.from({length:offset>=140 ? 3 : 35},(_,i)=>offset+i===0 ? sample : {...sample,id:offset+i+100,name:'Catálogo '+(offset+i)}))
      }
      return ok([sample])
    }
    const now = new Date().toISOString()
    if (path==='active_bundles') {
      if (state.failBundles) return ok({message:'Fixture bundles'},503)
      const bundles = ['pack','choice','expired'].map(id=>({id,title:id==='choice' ? 'Humble Choice de enero' : id==='expired' ? 'Oferta caducada' : 'Paquete de aventuras',
        store_name:'Humble Bundle',url:'https://www.humblebundle.com/',end_date:new Date(Date.now()+(id==='expired' ? -1 : 1)*86400000).toISOString(),tiers:[tier]}))
      return ok(params.has('id') ? bundles.filter(b=>'eq.'+b.id===params.get('id')) : bundles)
    }
    if (path==='games') {
      const id = Number(params.get('igdb_id')?.slice(3))
      const checkedAt = state.staleScores ? '2020-01-01' : now
      return ok(id===41 ? [{igdb_id:41,title:sample.name,summary:'Sinopsis guardada',cover_url:null,metacritic_score:86,metacritic_user_score:82,metacritic_updated_at:checkedAt,
        duracionde_time:{found:true,checked_at:checkedAt,main:14.5}}] : id===-81 ? [{igdb_id:-81,title:'Exclusivo de Steam',steam_app_id:81}] : [])
    }
    if (path==='users') return ok([{display_name:'Ana',username:'ana'}])
    if (path==='user_games') {
      if (params.get('select')?.includes('users!')) return ok([{users:{id:'amigo',username:'Leo'},status:'beaten'}])
      if (params.get('status')==='eq.playing') return ok(state.emptyPlaying ? [] : [{game_id:41,games:{igdb_id:41,title:sample.name}},{game_id:45,games:{igdb_id:45,title:'Juego en pausa'}}])
      return ok([{game_id:41,status:'playing',rating:9}])
    }
    if (path==='reviews') return ok(params.get('select')?.startsWith('id,game_id,status,rating,completion_type') ? [{game_id:45,status:'playing',completion_type:'on_hold'}] : [{id:1,comment:'Mi reseña de prueba',rating:9}])
    if (path==='v_friend_pairs') return ok([{friend_id:'amigo'}])
    if (path==='stash_game_stats') return ok([{stash_rating:8.2,played_count:16,last_stats_checked_at:state.stale ? '2020-01-01' : now}])
    if (path==='stash_sync_metadata') return ok([{last_checked_at:state.stale ? '2020-01-01' : now}])
    if (path==='stash_community_reviews') return ok([{id:'rev',game_id:41,stash_user_display_name:'Luna',comment:'Reseña de Stash',rating:7.5,games:{title:sample.name}}])
    if (['fetch-stash-reviews','fetch-stash-game-stats'].includes(path)) return ok({})
    if (path === 'fetch-duracionde-time') return ok({found:false,checked_at:now})
    if (path === 'get-metacritic-score') return ok({message:'Proveedor temporalmente inaccesible'},503)
    account.errors.push('Ruta de catálogo inesperada '+path)
    return ok({},404)
  })
  return {state,account}
}
