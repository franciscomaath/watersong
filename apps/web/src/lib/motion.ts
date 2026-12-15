import { flushSync } from 'react-dom'

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Executa `update` dentro de uma View Transition; sem suporte ou com movimento reduzido, direto. */
export function withTransition(update: () => void, opts?: { before?: () => void; after?: () => void }) {
  const run = () => flushSync(update)
  if (reducedMotion() || !document.startViewTransition) {
    run()
    return
  }
  opts?.before?.()
  const vt = document.startViewTransition(() => {
    run()
    opts?.after?.()
  })
  void vt.finished.finally(() => {
    document.querySelectorAll<HTMLElement>('[data-vt]').forEach((el) => (el.style.viewTransitionName = ''))
  })
}

/** Faísca de coração (microinteração). */
export function burst(el: HTMLElement) {
  if (reducedMotion()) return
  const r = el.getBoundingClientRect()
  for (let k = 0; k < 10; k++) {
    const s = document.createElement('span')
    const an = (k / 10) * Math.PI * 2
    s.className = 'spark'
    s.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;--dx:${Math.cos(an) * 34}px;--dy:${Math.sin(an) * 34}px;background:${k % 2 ? 'var(--acc)' : 'var(--heart)'}`
    document.body.appendChild(s)
    s.addEventListener('animationend', () => s.remove())
  }
}
