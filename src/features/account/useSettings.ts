import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getBackend, initialOwner } from '../../data/backend'
import { editCache, getCache, initializeCache } from '../../data/preferenceCache'
import type { CachedSettings } from '../../data/preferenceCache'
import { reconcileSettings } from '../../data/settingsRepository'
import { settingsSchema } from '../../data/settingsModel'
import type { Changes } from '../../data/settingsModel'

export function useSettings(owner: string) {
  const [record, setRecord] = useState<CachedSettings>()
  const [edits, setEdits] = useState<{ id: number; patch: Changes }[]>([])
  const revision = useRef(0)
  const [issue, setIssue] = useState('')
  const [syncing, setSyncing] = useState(false)
  const refresh = useRef<() => void>(() => {})
  const changes = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    let active = true
    let busy = false
    let again = false
    let initialized = false
    const lifetime = new AbortController()
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('corpus.preferences.' + owner) : null
    changes.current = channel
    async function reload() {
      const version = revision.current
      const current = await getCache(owner)
      if (active && current && version === revision.current) setRecord(current)
    }
    async function sync() {
      if (busy) { again = true; return }
      busy = true
      setSyncing(true)
      try {
        if (!initialized) {
          const cached = await initializeCache(owner, initialOwner)
          if (!active) return
          initialized = true
          setRecord(cached)
        }
        if (owner !== 'guest') {
          const timeout = new AbortController()
          const abort = () => timeout.abort()
          lifetime.signal.addEventListener('abort', abort, { once: true })
          const timer = setTimeout(abort, 10000)
          try { await reconcileSettings(getBackend(), owner, timeout.signal) }
          finally { clearTimeout(timer); lifetime.signal.removeEventListener('abort', abort) }
          if (!active) return
          await reload()
          channel?.postMessage('saved')
        }
        if (active) setIssue('')
      } catch {
        if (active) setIssue('No se pudieron cargar o sincronizar las preferencias. Comprueba el almacenamiento y la conexión.')
      } finally {
        busy = false
        if (active) {
          setSyncing(false)
          if (again) { again = false; void sync() }
        }
      }
    }
    refresh.current = () => { void sync() }
    const resume = () => { if (!document.hidden) void sync() }
    if (channel) channel.onmessage = () => { void reload().catch(() => { if (active) setIssue('No se pudieron leer las preferencias.') }) }
    window.addEventListener('online', resume)
    document.addEventListener('visibilitychange', resume)
    void sync()
    return () => {
      active = false
      lifetime.abort()
      window.removeEventListener('online', resume)
      document.removeEventListener('visibilitychange', resume)
      channel?.close()
      changes.current = null
      refresh.current = () => {}
    }
  }, [owner])

  const change = useCallback(async (patch: Changes) => {
    const valid = settingsSchema.partial().parse(patch)
    const id = ++revision.current
    setEdits(previous => [...previous, { id, patch: valid }])
    try {
      const next = await editCache(owner, current => ({
        values: { ...current.values, ...valid }, pending: owner === 'guest' ? {} : { ...current.pending, ...valid },
      }))
      setRecord(next)
      changes.current?.postMessage('changed')
      refresh.current()
    } catch { setIssue('No se pudieron guardar los cambios en este dispositivo.') }
    finally { setEdits(previous => previous.filter(edit => edit.id !== id)) }
  }, [owner])
  const visible = useMemo(() => {
    if (!record || !edits.length) return record
    const values = { ...record.values }
    for (const edit of edits) Object.assign(values, edit.patch)
    return { ...record, values }
  }, [record, edits])
  return { record: visible, syncing, issue, change, retry: () => refresh.current() }
}
