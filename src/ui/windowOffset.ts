import { observeWindowOffset } from '@tanstack/react-virtual'

// The router can restore the page before a virtual list subscribes again.
// Read the actual position immediately, without waiting for a scroll event.
export const windowOffset: typeof observeWindowOffset = (instance, update) => {
  update(window.scrollY, false)
  return observeWindowOffset(instance, update)
}
