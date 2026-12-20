import { usePlayer } from '../player/store'
import { Icon } from './Icons'

/** Interruptor "Continuar com músicas parecidas" (tocagem infinita). */
export function AutoContinueSwitch({ className = '' }: { className?: string }) {
  const on = usePlayer((s) => s.autoContinue)
  const set = usePlayer((s) => s.setAutoContinue)
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => set(!on)}
      className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-hover ${className}`}
    >
      <Icon name="inf" />
      <span className="min-w-0 flex-1 text-sm font-semibold">Continuar com músicas parecidas</span>
      <span aria-hidden className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${on ? 'bg-accent' : 'bg-muted/40'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
    </button>
  )
}

/** Versão em ícone para a barra do player. */
export function AutoContinueButton() {
  const on = usePlayer((s) => s.autoContinue)
  const set = usePlayer((s) => s.setAutoContinue)
  return (
    <button type="button" aria-label="Continuar com músicas parecidas" aria-pressed={on} title="Continuar com músicas parecidas" className={`ib ${on ? 'act' : ''}`} onClick={() => set(!on)}>
      <Icon name="inf" />
    </button>
  )
}
