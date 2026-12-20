import { Capacitor } from '@capacitor/core'
import { lazy, type ComponentType } from 'react'
import { deviceKey, sessionKey } from '../data/sessionKey'

// This only selects the public landing screen. All account access still goes
// through SessionLayout, including recovery links and native storage.
export function publicStart() {
  if (
    typeof location === 'undefined' || Capacitor.isNativePlatform() ||
    !['/', '/inicio'].includes(location.pathname) || location.search || location.hash
  )
    return false
  try {
    return !sessionKey || (localStorage.getItem(sessionKey) === null && localStorage.getItem(deviceKey(sessionKey)) === null)
  } catch {
    return false
  }
}

// React Router resolves every matched lazy route even if its parent hides the
// outlet. On a fresh visit, wait for the signed-in UI to actually mount.
export function accountScreen(load: () => Promise<ComponentType>) {
  return publicStart()
    ? { Component: lazy(async () => ({ default: await load() })) }
    : { lazy: async () => ({ Component: await load() }) }
}
