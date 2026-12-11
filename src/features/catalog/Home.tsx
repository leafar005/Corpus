import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { defaults, normalizedOrder, sectionLabels } from '../../data/settingsModel'
import { useAccount } from '../account/AccountLayout'
import { Bundles, Read, remaining, useCatalogSettings, useClock, useRead } from './CatalogUI'
import { GameGrid } from './GameGrid'
import { anticipated, globalReviews, playing } from './homeRepository'
import { gameId, object, str } from './model'
import s from './catalog.module.css'

const assets = import.meta.glob<string>('../../../assets/guest_showcase/*.jpg', { eager:true, import:'default', query:'?url' })
const slides = ['01','02','03'].flatMap(index => ['cyberpunk','rdr2','eldenring','tlou2','ghostoftsushima','deathstranding','godofwar'].map(name =>
  assets['../../../assets/guest_showcase/' + name + index + '.jpg'])).filter((url): url is string => Boolean(url))
type Slide = { image:string; title:string; url:string; link:string }
function Showcase({ list, eyebrow }: { list:Slide[]; eyebrow:string }) {
  const [index,setIndex] = useState(0)
  const [paused,setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (paused || list.length < 2) return
    const timer = setInterval(()=>{ if (!document.hidden) setIndex(i=>(i+1)%list.length) },7000)
    return ()=>clearInterval(timer)
  },[paused,list.length])
  const slide = list[index % list.length]
  if (!slide) return null
  return <section className={s.hero} aria-label="Destacados">
    {slide.image && <img src={slide.image} alt="" />}
    <span>{eyebrow}</span><h2>{slide.title}</h2><div className={s.row}><Link to={slide.url}>{slide.link}</Link></div>
    {list.length > 1 && <div className={s.row}><button onClick={()=>setIndex(i=>(i-1+list.length)%list.length)} aria-label="Imagen anterior">←</button>
      <button onClick={()=>setPaused(v=>!v)}>{paused ? 'Reanudar' : 'Pausar'}</button>
      <button onClick={()=>setIndex(i=>(i+1)%list.length)} aria-label="Imagen siguiente">→</button></div>}
  </section>
}
function Hero({ owner }: { owner?:string }) {
  const query = useRead('playing',[owner],signal=>playing(owner!,signal), Boolean(owner))
  if (!owner) return <Showcase eyebrow="Corpus" list={slides.map(image=>({image,title:'Comienza a registrar tus juegos ahora.',url:'/cuenta/entrar',link:'Iniciar sesión'}))} />
  return <Read query={query}>{({name,list})=>list.length
    ? <Showcase eyebrow={(name ? name + ' · ' : '') + 'Jugando actualmente'} list={list.map(game=>({image:game.backdrop,title:game.title,url:'/inicio/'+game.id,link:'Ver ficha'}))} />
    : <section className={s.box}><h2>{name ? 'Hola, ' + name : 'Tu actividad'}</h2><p>No tienes juegos en curso.</p><Link to="/buscar">Explorar juegos</Link></section>}</Read>
}
function Releases({ owner, full }: { owner?:string; full:boolean }) {
  const query = useRead('anticipated',[owner],signal=>anticipated(signal,owner))
  const now = useClock()
  return <Read query={query}>{list=>list.length ? <GameGrid list={list} caption={g=><small>{remaining(g.releaseAt,full,now)}</small>} /> : <p>No hay lanzamientos próximos.</p>}</Read>
}
function Activity() {
  const query = useRead('global-reviews',[],globalReviews)
  return <Read query={query}>{list=>list.length ? <ul className={s.notes}>{list.map(row=><li key={String(row.id)}><strong>{str(row.stash_user_display_name)}</strong>
    {gameId(row.game_id) && <Link to={'/inicio/'+row.game_id}>{str(object(row.games).title) || 'Ver juego'}</Link>}
    {row.rating != null && <span>{String(row.rating)}/10</span>}<p className={s.copy}>{str(row.comment)}</p></li>)}</ul> : <p>No hay reseñas recientes.</p>}</Read>
}
export function Home() {
  const {user, preferences} = useAccount()
  const settings = useCatalogSettings()
  const order = normalizedOrder(settings.home_sections_order,defaults.home_sections_order).filter(key=>!settings.home_sections_hidden.includes(key))
  if (!preferences.record && !preferences.issue) return <p role="status">Cargando Inicio…</p>
  return <div className={s.stack}><h1>Inicio</h1>{order.map(key=>{
    if (key === 'hero') return <Hero key={key} owner={user?.id} />
    if (!user && ['stash_activity','wishlist_anticipated'].includes(key)) return null
    return <section className={s.section} key={key}><h2>{sectionLabels[key]}</h2>
      {key === 'bundles_ending_soon' ? <Bundles days={settings.home_bundles_ending_soon_days} />
        : key === 'stash_activity' ? <Activity />
        : <Releases owner={key === 'wishlist_anticipated' ? user?.id : undefined}
          full={(key === 'wishlist_anticipated' ? settings.wishlist_countdown_style : settings.anticipated_countdown_style) === 'full'} />}</section>
  })}</div>
}
