import { useNavigate } from 'react-router'
import { withTransition } from '../lib/motion'

/** Navega com View Transition: a capa de origem "voa" até a capa de destino. */
export function useGo() {
  const navigate = useNavigate()
  return (to: string | number, src?: HTMLElement | null) => {
    withTransition(() => void navigate(to as string), {
      before: () => {
        if (src) {
          src.style.viewTransitionName = 'hero-cover'
          src.dataset.vt = ''
        }
      },
      after: () => {
        const dest = document.querySelector<HTMLElement>('[data-hero]')
        if (src) src.style.viewTransitionName = ''
        if (dest) {
          dest.style.viewTransitionName = 'hero-cover'
          dest.dataset.vt = ''
        }
      },
    })
  }
}

