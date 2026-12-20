import { useUi } from '../lib/ui'
import { currentTrack, usePlayer } from '../player/store'
import { Cover } from './Cover'
import { Icon } from './Icons'
import { ProgressBar, Range, TransportControls } from './PlayerControls'
import { useGo } from './useGo'
import { FavButton } from './TrackRow'
import { AutoContinueButton } from './AutoContinue'

/** Barra do player fixa no desktop (≥ 900px). */
export function PlayerBar({ inert }: { inert?: boolean }) {
  const track = usePlayer(currentTrack)
  const playing = usePlayer((s) => s.playing)
  const volume = usePlayer((s) => s.volume)
  const setVolume = usePlayer((s) => s.setVolume)
  const error = usePlayer((s) => s.error)
  const queueOpen = useUi((s) => s.queueOpen)
  const setQueueOpen = useUi((s) => s.setQueueOpen)
  const go = useGo()

  return (
    <footer inert={inert} className="relative col-span-2 hidden h-[84px] items-center gap-4 px-2.5 desk:grid desk:grid-cols-[1fr_1.5fr_1fr]" aria-label="Player">
      <div className="flex min-w-0 items-center gap-3">
        {track ? (
          <>
            <button type="button" aria-label="Abrir Agora tocando" className="rounded-lg transition-transform duration-[450ms] hover:scale-105 [transition-timing-function:var(--spring)]" onClick={(e) => go('/now-playing', e.currentTarget.querySelector('[data-cover]'))}>
              <Cover coverUrl={track.coverUrl} size={96} className="h-[58px] w-[58px] rounded-lg" />
            </button>
            <div className="min-w-0">
              <div className="truncate font-bold">{track.title}</div>
              <div className="truncate text-[13px] text-muted">{track.artist.name}</div>
            </div>
            <span className={`hidden h-4 w-3.5 items-end gap-0.5 min-[1100px]:inline-flex ${playing ? 'app-playing' : ''}`} aria-hidden="true">
              <span className="tr-on contents"><span className="eq !flex"><i /><i /><i /></span></span>
            </span>
            <FavButton track={track} />
          </>
        ) : (
          <p className="text-sm text-muted">Nada tocando</p>
        )}
      </div>
      <div className="flex flex-col items-center gap-0.5">
        <TransportControls />
        <ProgressBar className="max-w-[600px]" />
        {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      </div>
      <div className="flex items-center justify-end gap-1">
        <AutoContinueButton />
        <button type="button" aria-label="Fila" aria-pressed={queueOpen} className={`ib ${queueOpen ? 'act' : ''}`} onClick={() => setQueueOpen(!queueOpen)}><Icon name="queue" /></button>
        <span className="ib pointer-events-none" aria-hidden="true"><Icon name="vol" /></span>
        <Range label="Volume" className="max-w-[110px]" value={volume} max={1} step={0.01} onChange={setVolume} />
      </div>
    </footer>
  )
}
