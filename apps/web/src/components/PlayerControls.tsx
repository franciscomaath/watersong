import { formatTime } from '../lib/format'
import { usePlayer } from '../player/store'
import { NextIcon, PauseIcon, PlayIcon, PrevIcon, RepeatIcon, ShuffleIcon } from './Icons'

const btn = 'flex h-11 w-11 items-center justify-center rounded-full text-fg hover:bg-raised'

export function TransportControls() {
  const playing = usePlayer((s) => s.playing)
  const shuffle = usePlayer((s) => s.shuffle)
  const repeat = usePlayer((s) => s.repeat)
  const hasQueue = usePlayer((s) => s.queue.length > 0)
  const { toggle, next, previous, toggleShuffle, cycleRepeat } = usePlayer.getState()
  const repeatLabel = { off: 'Repetir: desligado', all: 'Repetir: fila', one: 'Repetir: faixa' }[repeat]

  return (
    <div className="flex items-center justify-center gap-1">
      <button type="button" aria-label="Aleatório" aria-pressed={shuffle} className={`${btn} ${shuffle ? 'text-accent' : 'text-muted'}`} onClick={toggleShuffle}>
        <ShuffleIcon width={20} height={20} />
      </button>
      <button type="button" aria-label="Faixa anterior" disabled={!hasQueue} className={btn} onClick={previous}>
        <PrevIcon />
      </button>
      <button
        type="button"
        aria-label={playing ? 'Pausar' : 'Tocar'}
        disabled={!hasQueue}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-water text-on-water disabled:opacity-50"
        onClick={toggle}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button type="button" aria-label="Próxima faixa" disabled={!hasQueue} className={btn} onClick={next}>
        <NextIcon />
      </button>
      <button type="button" aria-label={repeatLabel} aria-pressed={repeat !== 'off'} className={`relative ${btn} ${repeat !== 'off' ? 'text-accent' : 'text-muted'}`} onClick={cycleRepeat}>
        <RepeatIcon width={20} height={20} />
        {repeat === 'one' && <span className="absolute right-1.5 top-1.5 text-[10px] font-bold">1</span>}
      </button>
    </div>
  )
}

export function ProgressBar() {
  const position = usePlayer((s) => s.position)
  const duration = usePlayer((s) => s.duration)
  const seek = usePlayer((s) => s.seek)
  return (
    <div className="flex w-full items-center gap-3 text-xs tabular-nums text-muted">
      <span className="w-10 text-right">{formatTime(position)}</span>
      <input
        type="range"
        aria-label="Progresso da faixa"
        className="h-11 flex-1 accent-water"
        min={0}
        max={duration || 0}
        step={0.1}
        value={Math.min(position, duration || 0)}
        disabled={!duration}
        onChange={(e) => seek(Number(e.target.value))}
      />
      <span className="w-10">{formatTime(duration)}</span>
    </div>
  )
}
