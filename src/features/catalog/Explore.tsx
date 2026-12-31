import { PageBar } from '../../ui/BackButton'
import { Choices } from './FilterChoices'
import { FilterPanel } from './FilterPanel'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useNavigationType, useParams, useSearchParams, type SetURLSearchParams } from 'react-router'
import { useInfiniteQuery } from '@tanstack/react-query'
import { IconSearch, IconX } from '@tabler/icons-react'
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

function syncControls(form: HTMLFormElement, current: ReturnType<typeof catalogFilters>) {
  const orden = form.elements.namedItem('orden')
  if (orden instanceof HTMLSelectElement && orden.value !== current.sort) orden.value = current.sort
  const dirValue = current.ascending ? 'asc' : 'desc'
  const dir = form.elements.namedItem('dir')
  if (dir instanceof HTMLSelectElement && dir.value !== dirValue) dir.value = dirValue
  const active = new Set(current.filters.flatMap(f => f.ids.map(id => f.key + ':' + id)))
  form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach(box => {
    const checked = active.has(box.name + ':' + box.value)
    if (box.checked !== checked) box.checked = checked
  })
}

function SearchForm({ params, group, update }: { params: URLSearchParams; group?: Group; update: SetURLSearchParams }) {
  const values = catalogFilters(params, group)
  const initial = catalogFilters(new URLSearchParams(), group)
  const input = useRef<HTMLInputElement>(null)
  const navigation = useNavigationType()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const q = params.get('q') ?? ''
  const [prevQ, setPrevQ] = useState(q)
  const [text, setText] = useState(q)
  if (prevQ !== q) {
    setPrevQ(q)
    setText(q)
  }
  // Restore history before the first paint so it cannot overwrite a quick search.
  useLayoutEffect(() => {
    if (input.current && input.current.value !== q) input.current.value = q
    // WebKit can restore old control values after popstate, even on a newly
    // mounted fieldset. The URL, including removal of a category, wins.
    const form = input.current?.form
    if (form) syncControls(form, catalogFilters(params, group))
    // A user can already be typing or changing filters before the next frame.
    // A late reset must never discard that input.
    const frame = navigation === 'POP' && form
      ? requestAnimationFrame(() => {
          form.removeEventListener('input', cancelRestore)
          form.removeEventListener('change', cancelRestore)
          if (input.current && input.current.value !== q) input.current.value = q
          syncControls(form, catalogFilters(params, group))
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
  }, [q, params, navigation, group])
  function apply(form: HTMLFormElement, includeFilters: boolean) {
    clearTimeout(timer.current)
    const next = new URLSearchParams(params)
    next.delete('oferta')
    const data = new FormData(form)
    for (const key of includeFilters && data.has('orden') ? ['q', 'orden', 'dir', ...filterKeys] : ['q']) {
      next.delete(key)
      for (const item of data.getAll(key)) {
        const value = String(item).trim()
        if (key === 'orden' && value === initial.sort) continue
        if (key === 'dir' && value === (initial.ascending ? 'asc' : 'desc')) continue
        if (value) next.append(key, value)
      }
    }
    if (next.toString() !== params.toString()) update(next, { preventScrollReset: true })
  }
  return <form className={s.form} role="search" onSubmit={event => {
    event.preventDefault()
    apply(event.currentTarget, false)
  }}>
    <div className={s.search}>
      <div className={s.searchField}>
        <IconSearch size={20} aria-hidden />
        <input
          ref={input}
          name="q"
          type="search"
          aria-label="Buscar por título"
          placeholder="Busca un juego…"
          defaultValue={q}
          maxLength={180}
          onChange={event => {
            const form = event.currentTarget.form
            setText(event.currentTarget.value)
            clearTimeout(timer.current)
            if (form) timer.current = setTimeout(() => apply(form, false), 450)
          }}
        />
        {text.length > 0 && (
          <button
            type="button"
            className={s.searchClear}
            aria-label="Borrar texto"
            title="Borrar texto"
            onMouseDown={e => e.preventDefault()}
            onClick={event => {
              const form = event.currentTarget.form
              clearTimeout(timer.current)
              if (input.current) {
                input.current.value = ''
                input.current.focus({ preventScroll: true })
              }
              setText('')
              if (form) apply(form, false)
            }}
          >
            <IconX size={16} stroke={2.2} aria-hidden />
          </button>
        )}
      </div>
    </div>
    <FilterPanel count={values.filters.reduce((sum, f) => sum + f.ids.length, 0)}>
      {() => <>
      <div className={s.facets}>
        <div className={s.row}>
          <label>Ordenar por <select name="orden" defaultValue={values.sort} onChange={e => { if (e.currentTarget.form) apply(e.currentTarget.form, true) }}>
            {Object.entries(sorts).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
          </select></label>
          <label>Dirección <select name="dir" defaultValue={values.ascending ? 'asc' : 'desc'} onChange={e => { if (e.currentTarget.form) apply(e.currentTarget.form, true) }}>
            <option value="desc">Descendente</option>
            <option value="asc">Ascendente</option>
          </select></label>
        </div>
        {values.filters.map(({ key, ids }) => (
          <Choices
            key={key}
            platforms={key === 'platforms'}
            title={filterLabels[key]}
            count={ids.length}
            clear={fieldset => {
              fieldset.querySelectorAll<HTMLInputElement>('input:checked').forEach(box => { box.checked = false })
              if (fieldset.form) apply(fieldset.form, true)
            }}
            items={filterOptions[key].map(([, label]) => label)}
            input={label => {
              const id = filterOptions[key].find(([, name]) => name === label)![0]
              return <input type="checkbox" name={key} value={id} defaultChecked={ids.includes(id)} onChange={e => { if (e.currentTarget.form) apply(e.currentTarget.form, true) }} />
            }}
          />
        ))}
      </div>
      <div className={s.row}>
        <Button variant="outline" onClick={event => {
          const form = event.currentTarget.form
          if (!form) return
          form.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach(box => { box.checked = false })
          const orden = form.elements.namedItem('orden')
          if (orden instanceof HTMLSelectElement) orden.value = initial.sort
          const dir = form.elements.namedItem('dir')
          if (dir instanceof HTMLSelectElement) dir.value = initial.ascending ? 'asc' : 'desc'
          apply(form, true)
        }}>Limpiar filtros</Button>
      </div>
      </>}
    </FilterPanel>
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
  // A fast response can finish between two renders. Re-arm the observer for
  // the new last page even if the loading flag never appeared on screen.
  const pageCount = query.data?.pages.length
  useEffect(() => {
    if (!more.current || !hasNextPage || isFetchingNextPage || isFetchNextPageError) return
    const observer = new IntersectionObserver(([entry])=>{
      if (entry?.isIntersecting) void fetchNextPage({ cancelRefetch: false })
    })
    observer.observe(more.current)
    return ()=>observer.disconnect()
  },[fetchNextPage,hasNextPage,isFetchingNextPage,isFetchNextPageError,pageCount])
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
      return <>{list.length ? <GameGrid list={list} onSelect={onSelect} showStatus loadingMore={query.isFetchingNextPage} /> : <p>No se encontraron juegos.</p>}
        {query.isFetchNextPageError && <p role="alert">No se pudo cargar la siguiente página.</p>}
        {query.hasNextPage && <div ref={more}>{!query.isFetchingNextPage && <Button variant="outline" onClick={()=>void query.fetchNextPage({ cancelRefetch:false })}>
          {query.isFetchNextPageError ? 'Reintentar página' : 'Cargar más'}</Button>}</div>}</>
    }}</Read></section>
  </div>
}
