import { useState, useLayoutEffect } from 'react'

export function canViewDesign(email?: string) {
  return /^(?:test|test2|test3)@gmail\.com$/i.test(email ?? '')
}

// The remote settings table has no field for this display preference.
export function useCoverTitles(owner: string) {
  const key = 'corpus.coverTitles.' + owner
  const [visible, setVisible] = useState(() => {
    try {
      return localStorage.getItem(key) === '1'
    } catch {
      return false
    }
  })
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.coverTitles = String(visible)
    const sync = (e: StorageEvent) => {
      if (e.key === key) setVisible(e.newValue === '1')
    }
    window.addEventListener('storage', sync)
    return () => {
      delete root.dataset.coverTitles
      window.removeEventListener('storage', sync)
    }
  }, [visible, key])
  function toggle(value: boolean) {
    setVisible(value)
    try {
      localStorage.setItem(key, value ? '1' : '0')
    } catch {
      /* Private session */
    }
  }
  return { visible, toggle }
}
