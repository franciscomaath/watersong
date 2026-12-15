import { useCoverPalette } from '../lib/palette'
import { currentTrack, usePlayer } from '../player/store'
import { Cover } from './Cover'
import { Icon, PlayPauseIcons } from './Icons'
import { useGo } from './useGo'

/** Mini player flutuante, tingido com a cor da capa (celular). */
export function MiniPlayer() {
  const track = usePlayer(currentTrack)
  const playing = usePlayer((s) => s.playing)
  const position = usePlayer((s) => s.position)
  const duration = usePlayer((s) => s.duration)
  const { toggle, next } = usePlayer.getState()
  const [c1] = useCoverPalette(track?.coverUrl ?? null)
  const go = useGo()
  if (!track) return null

  return (
    <div className="relative mx-2 mb-1 overflow-hidden rounded-[14px] desk:hidden" style={{ background: `color-mix(in srgb, ${c1} 45%, var(--s2))`, transition: 'background 1s' }}>
      <div className="flex h-16 items-center gap-1 pl-2 pr-1.5">
        <button type="button" aria-label={`Abrir Agora tocando: ${track.title}`} className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={(e) => go('/now-playing', e.currentTarget.querySelector('[data-cover]'))}>
          <Cover coverUrl={track.coverUrl} size={96} className="h-[46px] w-[46px] rounded-lg" />
          <span className="min-w-0">
            <span className="block truncate font-bold">{track.title}</span>
            <span className="block truncate text-[13px] text-muted">{track.artist.name}</span>
          </span>
        </button>
        <button type="button" aria-label={playing ? 'Pausar' : 'Tocar'} className="pp h-11 w-11" onClick={toggle}><PlayPauseIcons playing={playing} /></button>
        <button type="button" aria-label="Próxima faixa" className="ib" onClick={next}><Icon name="next" /></button>
      </div>
      <div className="absolute inset-x-2.5 bottom-0 h-[3px] rounded bg-fg/20" aria-hidden="true">
        <div className="h-full rounded bg-fg" style={{ width: `${duration ? Math.min(100, (position / duration) * 100) : 0}%` }} />
      </div>
    </div>
  )
}
