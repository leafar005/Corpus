import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useRead } from '../catalog/CatalogUI'
import { refreshLibrary } from '../library/cache'
import { match, type Entry, type Progress } from './match'
import { read } from './read'
import { createPlan, save } from './save'
import { download, link, steamProfile } from './steam'
type Task = {
  mode: 'steam' | 'file' | 'save' | 'link'
  run: (signal: AbortSignal, progress: Progress) => Promise<Entry[] | Awaited<ReturnType<typeof save>> | void>
}
type Meter = { message: string; current: number; total?: number }

export function useImport(owner: string) {
  const client = useQueryClient()
  const profile = useRead('steam-profile', [owner], (signal) => steamProfile(owner, signal))
  const active = useRef<AbortController | null>(null)
  const [meter, setMeter] = useState<Meter>()
  const [issue, setIssue] = useState('')
  const [retry, setRetry] = useState<Task>()
  const [entries, setEntries] = useState<Entry[]>()
  const [result, setResult] = useState<Awaited<ReturnType<typeof save>>>()
  const [hours, setHours] = useState(3)
  const [unlink, setUnlink] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [mode, setMode] = useState<Task['mode']>()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(
    () => () => {
      active.current?.abort()
      active.current = null
    },
    [],
  )
  function reset() {
    setResult(undefined)
    setRetry(undefined)
    setEntries(undefined)
    setIssue('')
  }
  async function start(task: Task) {
    if (active.current) return
    const controller = (active.current = new AbortController())
    const { signal } = controller
    const progress: Progress = (message, current, total) => {
      if (active.current === controller && !signal.aborted) setMeter({ message, current, total })
    }
    reset()
    setMode(task.mode)
    setStopping(false)
    progress('Preparando…', 0)
    heading.current?.focus()
    window.scrollTo(0, 0)
    try {
      const output = await task.run(signal, progress)
      if (active.current !== controller) return
      if (task.mode !== 'save') signal.throwIfAborted()
      if (Array.isArray(output)) setEntries(output)
      else if (output) setResult(output)
    } catch (error) {
      if (active.current !== controller) return
      const writing = task.mode === 'save'
      setIssue(
        signal.aborted
          ? writing
            ? 'Importación interrumpida. Los lotes confirmados se conservan.'
            : 'Operación cancelada.'
          : writing
            ? 'No se completó el guardado. Puedes continuar sin duplicar reseñas.'
            : error instanceof Error
              ? error.message
              : 'No se pudo completar la operación.',
      )
      controller.abort()
      setRetry(task)
    } finally {
      if (task.mode === 'save') {
        void refreshLibrary(client)
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('corpus.library')
          channel.postMessage({ changed: true })
          channel.close()
        }
      }
      if (active.current === controller) {
        active.current = null
        setMeter(undefined)
        if (task.mode === 'link') void profile.refetch()
      }
    }
  }
  function fromFile(file: File) {
    void start({
      mode: 'file',
      run: async (signal, progress) => {
        progress('Leyendo archivo', 0)
        const items = await read(file, signal, (n) => progress('Leyendo archivo', n))
        return match(items, signal, progress)
      },
    })
  }
  function fromSteam() {
    const pages = new Map<number, Entry>()
    const jobId = crypto.randomUUID()
    void start({
      mode: 'steam',
      run: (signal, progress) => download(owner, Math.round(hours * 60), pages, signal, progress, jobId),
    })
  }
  function changeLink(value: string | null) {
    setUnlink(false)
    void start({ mode: 'link', run: (signal) => link(owner, value, signal) })
  }

  function submit(items: Entry[]) {
    try {
      const plan = createPlan(owner, items)
      void start({ mode: 'save', run: (signal, progress) => save(plan, signal, progress) })
    } catch (error) {
      setIssue(error instanceof Error ? error.message : 'Comprueba las reseñas seleccionadas.')
    }
  }
  function cancel() {
    setStopping(true)
    active.current?.abort()
  }
  return {
    profile,
    meter,
    issue,
    retry,
    entries,
    result,
    hours,
    setHours,
    unlink,
    setUnlink,
    stopping,
    mode,
    heading,
    reset,
    start,
    fromFile,
    fromSteam,
    changeLink,
    submit,
    cancel,
  }
}
