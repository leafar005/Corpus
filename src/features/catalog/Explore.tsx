import { PageBar } from '../../ui/BackButton'
import { Skeleton } from '../../ui/Skeleton'
import { Choices } from './FilterChoices'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router'
import { useInfiniteQuery } from '@tanstack/react-query'
import { IconAdjustmentsHorizontal, IconSearch } from '@tabler/icons-react'
import { Button } from '../../ui/Primitives'
import { tabForPath } from '../../app/navigation'
import { Bundles, Read } from './CatalogUI'
import { GameGrid } from './GameGrid'
import { catalogKey, igdb } from './api'
import { filterLabels, filterOptions } from './filterOptions'
import { catalogFilters, filterKeys, listQuery, pageSize, sorts } from './queries'
import type { Group, GroupKind } from './queries'
import { gameId, games } from './model'
import type { Game } from './model'
import s from './catalog.module.css'

function SearchForm({ params, group, update }: { params: URLSearchParams; group?: Group; update: (params: URLSearchParams) => void }) {
  const values = catalogFilters(params, group)
  const initial = catalogFilters(new URLSearchParams(), group)
  const input = useRef<HTMLInputElement>(null)
  const details = useRef<HTMLDetailsElement>(null)
  const [opened, setOpened] = useState(false)
  const [dismissed, setDismissed] = useState(0)
  const navigation = useNavigationType()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const q = params.get('q') ?? ''
  const facetParams = new URLSearchParams(params)
  facetParams.delete('q')
  facetParams.delete('oferta')
  const facetKey = facetParams.toString() + '#' + dismissed
  // Restore history before the first paint so it cannot overwrite a quick search.
  useLayoutEffect(() => {
    if (input.current && input.current.value !== q) input.current.value = q
    // WebKit can restore old control values after popstate, even on a newly
    // mounted fieldset. The URL, including removal of a category, wins.
    const form = input.current?.form
    // A user can already be typing or changing filters before the next frame.
    // A late reset must never discard that input.
    const frame = navigation === 'POP' && form
      ? requestAnimationFrame(() => {
          form.removeEventListener('input', cancelRestore)
          form.removeEventListener('change', cancelRestore)
          form.reset()
        })
      : undefined
    function cancelRestore() {
      if (frame !== undefined) cancelAnimationFrame(frame)
    }
    if (frame !== undefined && form) {
      form.addEventListener('input', cancelRestore, { once: true })
      form.addEventListener('change', cancelRestore, { once: true })
    }
    return () => {
      cancelRestore()
      form?.removeEventListener('input', cancelRestore)
      form?.removeEventListener('change', cancelRestore)
      clearTimeout(timer.current)
    }
  }, [q, params, navigation])
  function apply(form: HTMLFormElement, includeFilters: boolean) {
    clearTimeout(timer.current)
    const next = new URLSearchParams(params)
    next.delete('oferta')
    const data = new FormData(form)
    // Until the first expansion the URL owns the filters, including deep links.
    // Debounced query input updates only `q` so unapplied facet edits never leak.
    for (const key of includeFilters && data.has('orden') ? ['q', 'orden', 'dir', ...filterKeys] : ['q']) {
      next.delete(key)
      for (const item of data.getAll(key)) {
        const value = String(item).trim()
        if (key === 'orden' && value === initial.sort) continue
        if (key === 'dir' && value === (initial.ascending ? 'asc' : 'desc')) continue
        if (value) next.append(key, value)
      }
    }
    if (next.toString() !== params.toString()) update(next)
  }
  return <form className={s.form} role="search" onSubmit={event => {
    event.preventDefault()
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    const fromFilters = Boolean(
      (submitter && details.current?.contains(submitter)) ||
      details.current?.contains(document.activeElement),
    )
    apply(event.currentTarget, fromFilters)
  }}>
    <div className={s.search}><IconSearch size={20} aria-hidden /><input ref={input} name="q" type="search" aria-label="Buscar por título" placeholder="Busca un juego…" defaultValue={q} maxLength={180}
      onChange={event => { const form = event.currentTarget.form; clearTimeout(timer.current); if (form) timer.current = setTimeout(() => apply(form, false), 450) }} />
      <Button type="submit">Buscar</Button></div>
    <details ref={details} className={s.filters} onToggle={event => {
      if (event.currentTarget.open) setOpened(true)
      else setDismissed(n => n + 1)
    }}><summary title="Filtros y orden" aria-label="Filtros y orden"><IconAdjustmentsHorizontal size={20} aria-hidden /><span>Filtros y orden</span>{values.filters.some(f=>f.ids.length) && ' · ' + values.filters.reduce((sum,f)=>sum+f.ids.length,0)}</summary>
      {opened && <>
      <div key={facetKey} className={s.facets}><div className={s.row}><label>Ordenar por <select name="orden" defaultValue={values.sort}>
        {Object.entries(sorts).map(([id,name])=><option value={id} key={id}>{name}</option>)}</select></label>
        <label>Dirección <select name="dir" defaultValue={values.ascending ? 'asc' : 'desc'}><option value="desc">Descendente</option><option value="asc">Ascendente</option></select></label></div>
      {values.filters.map(({key,ids}) => <Choices key={key} platforms={key==='platforms'} title={filterLabels[key]}
        clear={fieldset=>fieldset.querySelectorAll<HTMLInputElement>('input:checked').forEach(box=>{ box.checked = false })}
        items={filterOptions[key].map(([,label])=>label)} input={label=>{
          const id=filterOptions[key].find(([,name])=>name===label)![0]
          return <input type="checkbox" name={key} value={id} defaultChecked={ids.includes(id)}/>
        }}/>)}</div>
      <div className={s.row}><Button type="submit">Aplicar filtros</Button><Button variant="outline" onClick={event => {
        const form = event.currentTarget.form
        if (!form) return
        form.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach(box=>{ box.checked = false })
        apply(form, true)
      }}>Limpiar filtros</Button></div>
      </>}
    </details>
  </form>
}

// The bundle strip above the grid can change height after the router has scrolled to the anchor.
function useExploreAnchor() {
  const { hash, key } = useLocation()
  const navigation = useNavigationType()
  useEffect(() => {
    if (navigation !== 'PUSH' || (hash !== '#populares' && hash !== '#bundles')) return
    const target = document.getElementById(hash.slice(1))
    const bundles = document.getElementById('bundles')
    if (!target || !bundles) return
    const controller = new AbortController()
    const observer = new ResizeObserver(() => {
      target.scrollIntoView({ block: 'start' })
      if (!bundles.querySelector('[data-skeleton]') && !target.querySelector('[data-skeleton="grid"]')) stop()
    })
    function stop() {
      observer.disconnect()
      controller.abort()
    }
    observer.observe(bundles)
    observer.observe(target)
    for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
      window.addEventListener(name, stop, { signal: controller.signal, passive: true })
    return stop
  }, [hash, key, navigation])
}

const groupNames: Record<GroupKind,string> = { coleccion:'Colección', franquicia:'Franquicia', estudio:'Estudio', editor:'Distribuidora' }
export function Explore() {
  useExploreAnchor()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  if (pathname !== '/buscar/seleccionar') return <CatalogSearch />
  const destination = tabForPath(params.get('pestana') ?? '/buscar') ?? '/buscar'
  return <CatalogSearch onSelect={game => { void navigate(destination + '/' + game.id, { replace: true }) }} />
}

export function CatalogSearch({ onSelect }: { onSelect?: (game: Game) => void }) {
  const { kind,groupId } = useParams()
  const id = gameId(groupId)
  const [params,update] = useSearchParams()
  const selector = Boolean(onSelect)
  const group: Group | undefined = kind && Object.hasOwn(groupNames,kind) && id && id > 0 ? {kind:kind as GroupKind,id} : undefined
  const destination = selector ? tabForPath(params.get('pestana') ?? '/buscar') ?? '/buscar' : undefined
  const filters = catalogFilters(params, group)
  const query = useInfiniteQuery({ queryKey: catalogKey('search',filters,group), initialPageParam:0,
    enabled: !kind || Boolean(group),
    queryFn: async ({ pageParam, signal }) => {
      const raw = await igdb(listQuery(filters,pageParam,group),signal)
      return { list:games(raw), next:raw.length === pageSize ? pageParam + pageSize : undefined }
    }, getNextPageParam:page=>page.next })
  const more = useRef<HTMLDivElement>(null)
  const { fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = query
  useEffect(() => {
    if (!more.current || !hasNextPage || isFetchingNextPage || isFetchNextPageError) return
    const observer = new IntersectionObserver(([entry])=>{
      if (entry?.isIntersecting) void fetchNextPage({ cancelRefetch: false })
    })
    observer.observe(more.current)
    return ()=>observer.disconnect()
  },[fetchNextPage,hasNextPage,isFetchingNextPage,isFetchNextPageError])
  const title = group ? groupNames[group.kind] + ' · ' + (params.get('nombre') || group.id) : selector ? 'Seleccionar juego' : 'Explorar'
  if (kind && !group)
    return (
      <div className={s.stack}>
        <PageBar fallback="/buscar" />
        <h1>Agrupación no disponible</h1>
      </div>
    )
  const popular = !selector && !group && !filters.text && !filters.filters.some(f=>f.ids.length)
  return <div className={s.stack}>
    {group && <PageBar fallback="/buscar" />}
    <h1>{title}</h1>
    {selector && <Link to={destination + (gameId(params.get('origen')) ? '/' + gameId(params.get('origen')) : '')}>Cancelar selección</Link>}
    <SearchForm params={params} group={group} update={update} />
    {popular && <section id="bundles" className={s.section}><h2>Bundles activos</h2><Bundles offer={params.get('oferta')} /></section>}
    <section id={popular ? 'populares' : undefined} className={s.section}><h2>{popular ? 'Juegos populares' : 'Resultados'}</h2><Read query={query} shape="grid">{data => {
      const list = [...new Map(data.pages.flatMap(p=>p.list).map(g=>[g.id,g])).values()]
      return <>{list.length ? <GameGrid list={list} onSelect={onSelect} showStatus /> : <p>No se encontraron juegos.</p>}
        {query.isFetchingNextPage && <Skeleton shape="strip" />}
        {query.isFetchNextPageError && <p role="alert">No se pudo cargar la siguiente página.</p>}
        {query.hasNextPage && <div ref={more}><Button variant="outline" disabled={query.isFetchingNextPage} onClick={()=>void query.fetchNextPage({ cancelRefetch:false })}>
          {query.isFetchingNextPage ? 'Cargando…' : query.isFetchNextPageError ? 'Reintentar página' : 'Cargar más'}</Button></div>}</>
    }}</Read></section>
  </div>
}
