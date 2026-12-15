import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { reducedMotion } from './motion'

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
    ?.setAttribute('content', theme === 'light' ? '#eef3f1' : '#07080a')
}

export function initTheme() {
  apply(read())
}

/** Alterna o tema; com View Transitions, o novo tema "abre" em círculo a partir do botão. */
export function toggleTheme(btn?: HTMLElement | null) {
  const next: Theme = read() === 'dark' ? 'light' : 'dark'
  const commit = () => {
    localStorage.setItem(KEY, next)
    apply(next)
    listeners.forEach((l) => l())
  }
  if (!btn || reducedMotion() || !document.startViewTransition) {
    commit()
    return
  }
  const r = btn.getBoundingClientRect()
  const x = r.left + r.width / 2
  const y = r.top + r.height / 2
  const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const root = document.documentElement
  root.classList.add('vt-theme')
  const vt = document.startViewTransition(() => flushSync(commit))
  void vt.ready
    .then(() =>
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${R}px at ${x}px ${y}px)`] },
        { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    .catch(() => {})
  void vt.finished.finally(() => root.classList.remove('vt-theme'))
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
