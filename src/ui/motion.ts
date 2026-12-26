export function reduceMotion() {
  return document.documentElement.hasAttribute('data-no-motion') ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
}

export const slideEasing = 'cubic-bezier(.22,.72,.18,1)'
