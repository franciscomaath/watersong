import { formatTime } from '../lib/format'
import { usePlayer } from '../player/store'
import { Icon, PlayPauseIcons } from './Icons'

export function Range({ label, value, max, step, onChange, disabled, className = '' }: {
  label: string; value: number; max: number; step: number; onChange: (v: number) => void; disabled?: boolean; className?: string
}) {
  const p = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <input
      type="range" aria-label={label} className={`rng ${className}`} min={0} max={max} step={step}
      value={Math.min(value, max)} disabled={disabled} style={{ '--p': `${p}%` } as React.CSSProperties}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  )
}

/** `big` = botão grande do Agora tocando (branco); senão botão do player (cor de texto). */
export function TransportControls({ big = false }: { big?: boolean }) {
  const playing = usePlayer((s) => s.playing)
  const shuffle = usePlayer((s) => s.shuffle)
  const repeat = usePlayer((s) => s.repeat)
  const hasQueue = usePlayer((s) => s.queue.length > 0)
  const { toggle, next, previous, toggleShuffle, cycleRepeat } = usePlayer.getState()
  const repeatLabel = { off: 'Repetir: desligado', all: 'Repetir: fila', one: 'Repetir: faixa' }[repeat]
  const sz = big ? '!h-[26px] !w-[26px]' : ''
  return (
    <div className={`flex items-center ${big ? 'w-full justify-between' : 'gap-1.5'}`}>
      <button type="button" aria-label="Aleatório" aria-pressed={shuffle} className={`ib ${shuffle ? 'act' : ''}`} onClick={toggleShuffle}><Icon name="shuf" className={sz} /></button>
      <button type="button" aria-label="Faixa anterior" disabled={!hasQueue} className="ib" onClick={previous}><Icon name="prev" className={sz} /></button>
      <button type="button" aria-label={playing ? 'Pausar' : 'Tocar'} disabled={!hasQueue}
        className={`pp disabled:opacity-50 ${big ? 'h-[72px] w-[72px] bg-white text-[#06080a] desk:h-20 desk:w-20' : 'h-11 w-11 bg-fg text-ink'}`} onClick={toggle}>
        <PlayPauseIcons playing={playing} />
      </button>
      <button type="button" aria-label="Próxima faixa" disabled={!hasQueue} className="ib" onClick={next}><Icon name="next" className={sz} /></button>
      <button type="button" aria-label={repeatLabel} aria-pressed={repeat !== 'off'} className={`ib ${repeat !== 'off' ? 'act' : ''}`} onClick={cycleRepeat}>
        <Icon name="rep" className={sz} />
        {repeat === 'one' && <span className="absolute right-[7px] top-2 text-[9px] font-extrabold">1</span>}
      </button>
    </div>
  )
}

export function ProgressBar({ className = '' }: { className?: string }) {
  const position = usePlayer((s) => s.position)
  const duration = usePlayer((s) => s.duration)
  const seek = usePlayer((s) => s.seek)
  return (
    <div className={`flex w-full items-center gap-2.5 text-xs tabular-nums text-muted ${className}`}>
      <span className="w-10 text-right">{formatTime(position)}</span>
      <Range label="Progresso da faixa" value={position} max={duration || 0} step={0.1} disabled={!duration} onChange={seek} />
      <span className="w-10">{formatTime(duration)}</span>
    </div>
  )
}
