import { Link } from 'react-router'
import { currentTrack, usePlayer } from '../player/store'
import { Cover } from './Cover'
import { VolumeIcon } from './Icons'
import { ProgressBar, TransportControls } from './PlayerControls'

/** Barra do player fixa no desktop (≥ 900px). */
export function PlayerBar() {
  const track = usePlayer(currentTrack)
  const volume = usePlayer((s) => s.volume)
  const setVolume = usePlayer((s) => s.setVolume)
  const error = usePlayer((s) => s.error)

  return (
    <footer className="hidden h-24 items-center gap-6 border-t border-line bg-panel px-4 desk:grid desk:grid-cols-[1fr_minmax(0,2fr)_1fr]" aria-label="Player">
      <div className="flex min-w-0 items-center gap-3">
        {track ? (
          <>
            <Cover coverUrl={track.coverUrl} size={96} className="h-14 w-14 shrink-0 rounded-md" />
            <div className="min-w-0">
              <Link to="/now-playing" className="block truncate font-medium hover:underline">{track.title}</Link>
              <Link to={`/artist/${track.artist.id}`} className="block truncate text-sm text-muted hover:underline">{track.artist.name}</Link>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">Nada tocando</p>
        )}
      </div>
      <div className="flex flex-col items-center">
        <TransportControls />
        <ProgressBar />
        {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      </div>
      <div className="flex items-center justify-end gap-2 text-muted">
        <VolumeIcon width={20} height={20} />
        <input type="range" aria-label="Volume" className="h-11 w-28 accent-water" min={0} max={1} step={0.01} value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
      </div>
    </footer>
  )
}
