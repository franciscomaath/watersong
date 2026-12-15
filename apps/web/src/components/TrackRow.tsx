import type { TrackDto } from '../api/types'
import { formatTime } from '../lib/format'
import { currentTrack, usePlayer } from '../player/store'
import { Cover } from './Cover'

type Props = { track: TrackDto; onPlay: () => void }

export function TrackRow({ track, onPlay }: Props) {
  const isCurrent = usePlayer((s) => currentTrack(s)?.id === track.id)
  return (
    <button type="button" onClick={onPlay} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-1 text-left hover:bg-raised">
      <Cover coverUrl={track.coverUrl} size={96} className="h-11 w-11 shrink-0 rounded-md" />
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-medium ${isCurrent ? 'text-accent' : ''}`}>{track.title}</span>
        <span className="block truncate text-sm text-muted">{track.artist.name} · {track.album.title}</span>
      </span>
      <span className="shrink-0 text-sm tabular-nums text-muted">{formatTime(track.durationMs / 1000)}</span>
    </button>
  )
}
