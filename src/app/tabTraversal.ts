let restore: ((event: PopStateEvent) => void) | undefined

// Register before createBrowserRouter. Window can deliver popstate listeners
// in registration order even when the later listener requests capture.
export function onTabTraversal(event: PopStateEvent) {
  restore?.(event)
}

export function collapseTab(depth: number, index: number, key: string, finish: (matched: boolean) => void) {
  function finishTraversal(matched = false) {
    window.clearTimeout(timer)
    restore = undefined
    finish(matched)
  }
  const timer = window.setTimeout(finishTraversal, 1000)
  restore = event => finishTraversal(event.state?.idx === index && (event.state?.key ?? 'default') === key)
  history.go(-depth)
  return () => finishTraversal()
}
