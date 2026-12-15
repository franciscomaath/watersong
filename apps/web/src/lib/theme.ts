import { useSyncExternalStore } from 'react'

export type Theme = 'dark' | 'light'
const KEY = 'ws-theme'
const listeners = new Set<() => void>()

function read(): Theme {
  return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'light' ? '#ffffff' : '#000000')
}

export function initTheme() {
  apply(read())
}

export function toggleTheme() {
  const next: Theme = read() === 'dark' ? 'light' : 'dark'
  localStorage.setItem(KEY, next)
  apply(next)
  listeners.forEach((l) => l())
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    read,
  )
}
