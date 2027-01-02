import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useBackSwipe } from './useBackSwipe'
import { BackPreviews } from './backPreviews'
import { collapseTab } from './tabTraversal'
import { createPath, useLocation, useNavigate, type Location } from 'react-router'
import { inSettings, tabForPath, type TabPath } from './navigation'

type Entry = Pick<Location, 'pathname' | 'search' | 'hash' | 'state' | 'key'>

function root(path: TabPath): Entry {
  return { pathname: path, search: '', hash: '', state: null, key: crypto.randomUUID() }
}

// Each tab remembers its route stack. On mobile the browser history below
// the current screen should contain only the parents of the selected tab.
export function useTabHistory(mobile: boolean) {
  const [previews] = useState(() => new BackPreviews())
  const location = useLocation()
  const navigate = useNavigate()
  const stacks = useRef(new Map<TabPath, Entry[]>())
  const current = useRef<{ index: number; tab: TabPath }>(undefined)
  const pending = useRef<() => void>(undefined)
  const active = tabForPath(location.pathname)

  useLayoutEffect(() => {
    // Settings sit above the tab that opened them, with no tab selected.
    // Remember the underlying section when leaving via the bottom bar.
    if (!active) {
      if (!inSettings(location.pathname)) current.current = undefined
      return
    }
    const index = history.state?.idx ?? 0
    const previous = current.current
    current.current = { index, tab: active }
    const stack = stacks.current.get(active) ?? []
    const known = stack.findIndex(entry => entry.key === location.key)
    if (known >= 0) stack.length = known
    else if (!location.state?.tabFrom || !mobile) {
      if (active !== previous?.tab) stack.length = 0
      else if (index <= previous.index) stack.length = Math.max(0, stack.length + index - previous.index - 1)
    }
    stack.push(location)
    stacks.current.set(active, stack)
  }, [active, location, mobile])

  useLayoutEffect(() => () => pending.current?.(), [])
  const parentKey = useCallback(() => active && stacks.current.get(active)?.at(-2)?.key, [active])
  useBackSwipe(mobile, location.key, parentKey, previews)

  function select(path: TabPath) {
    if (pending.current) return
    const branch = current.current
    const stack = branch && stacks.current.get(branch.tab)
    const saved = path === active ? undefined : stacks.current.get(path)
    const next = saved?.slice() ?? [root(path)]
    if (next[0]!.pathname !== path) next.unshift(root(path))
    const target = next.at(-1)!
    const state = { ...target.state, tabFrom: location.key }
    const index = history.state?.idx ?? 0
    const base = branch && stack ? Math.max(0, branch.index - stack.length + 1) : index
    const depth = index - base

    // Rebuild only entries owned by this tab layout. Keep the original keys
    // so ScrollRestoration can recover the section, filters and scroll offset.
    function restore(entries: Entry[]) {
      for (const [i, entry] of entries.entries()) {
        const data = { idx: base + i, key: entry.key, usr: entry === target ? state : entry.state }
        if (i === 0) history.replaceState(data, '', createPath(entry))
        else history.pushState(data, '', createPath(entry))
      }
    }

    if (depth <= 0 || !stack) {
      const parents = next.slice(0, -1)
      restore(parents)
      stacks.current.set(path, parents)
      void navigate(createPath(target), { replace: next.length === 1, state })
      return
    }

    // Collapse only the outgoing branch. Install the selected stack before
    // React Router reads the POP so the old root never becomes a screen.
    pending.current = collapseTab(depth, base, stack[0]!.key, matched => {
      pending.current = undefined
      if (!matched) return
      restore(next)
      stacks.current.set(path, next)
    })
  }

  return {
    previews,
    last: (path: TabPath) => {
      const last = stacks.current.get(path)?.at(-1)
      return last ? createPath(last) : path
    },
    select: mobile ? select : undefined,
  }
}
