import { Link, useParams } from 'react-router'
import { Art, printedDate, Read, remaining, useCatalogTab, useClock, useRead } from './CatalogUI'
import { loadBundle } from './homeRepository'
import { bundleGame, httpUrl, str } from './model'
import s from './catalog.module.css'

export function Bundle() {
  const { bundleId = '' } = useParams()
  const tab = useCatalogTab()
  const query = useRead('bundle',[bundleId],signal=>loadBundle(bundleId,signal))
  const now = useClock()
  return <Read query={query}>{bundle=>{
    if (!bundle) return <section className={s.section}><h1>Bundle no disponible</h1><Link to="/buscar">Volver a Explorar</Link></section>
    const flat = /fanatical/i.test(bundle.store) || /humble choice/i.test(bundle.title)
    const tiers = flat ? [{ name:'Juegos incluidos',items:bundle.tiers.flatMap(t=>t.items) }] : bundle.tiers
    return <article className={s.stack}><div><p>{bundle.store}</p><h1>{bundle.title}</h1></div>
      <div className={s.row}>{bundle.end && <span>{printedDate(bundle.end)} · {remaining(bundle.end,true,now)}</span>}
        {bundle.url && <a href={bundle.url} target="_blank" rel="noreferrer">Abrir tienda</a>}</div>
      {tiers.filter(t=>t.items.length).map((tier,index)=><section key={index} className={s.section}><h2>{tier.name}</h2><div className={s.grid}>
        {tier.items.map((row,i)=>{
          const game = bundleGame(row)
          const title = game?.title || str(row.title) || str(row.name) || 'Juego sin título'
          const content = <><Art src={game?.cover || httpUrl(row.cover_url)} className={s.cover} /><strong>{title}</strong></>
          const source = game && game.id < 0 ? '?bundle='+encodeURIComponent(bundle.id) : ''
          return game ? <Link to={tab+'/'+game.id+source} key={i} className={s.game}>{content}</Link> : <div key={i} className={s.game}>{content}</div>
        })}</div></section>)}
      {!tiers.some(t=>t.items.length) && <p>La tienda aún no ha publicado los juegos incluidos.</p>}
    </article>
  }}</Read>
}
