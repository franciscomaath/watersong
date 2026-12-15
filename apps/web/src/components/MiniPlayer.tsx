import { useNavigate } from 'react-router'
import { currentTrack, usePlayer } from '../player/store'
import { Cover } from './Cover'
import { NextIcon, PauseIcon, PlayIcon } from './Icons'

/** Mini player flutuante acima da barra de abas (celular). */
export function MiniPlayer() {
  const track = usePlayer(currentTrack)
  const playing = usePlayer((s) => s.playing)
  const position = usePlayer((s) => s.position)
  const duration = usePlayer((s) => s.duration)
  const { toggle, next } = usePlayer.getState()
  const navigate = useNavigate()
  if (!track) return null

  return (
    <div className="relative mx-2 mb-2 overflow-hidden rounded-xl border border-line bg-raised shadow-lg desk:hidden">
      <div className="flex items-center gap-1 pr-1">
        <button type="button" aria-label={`Abrir Agora tocando: ${track.title}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 p-2 text-left" onClick={() => void navigate('/now-playing')}>
          <Cover coverUrl={track.coverUrl} size={96} className="h-11 w-11 shrink-0 rounded-md" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{track.title}</span>
            <span className="block truncate text-xs text-muted">{track.artist.name}</span>
          </span>
        </button>
        <button type="button" aria-label={playing ? 'Pausar' : 'Tocar'} className="flex h-11 w-11 items-center justify-center rounded-full" onClick={toggle}>
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button type="button" aria-label="Próxima faixa" className="flex h-11 w-11 items-center justify-center rounded-full" onClick={next}>
          <NextIcon />
        </button>
      </div>
      <div className="h-0.5 bg-line" aria-hidden="true">
        <div className="h-full bg-water" style={{ width: `${duration ? Math.min(100, (position / duration) * 100) : 0}%` }} />
      </div>
    </div>
  )
}
