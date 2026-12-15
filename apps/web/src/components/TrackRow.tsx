import { useState } from 'react'
import { isFavorite, useFavOverride, usePlaylistActions, usePlaylists, useToggleFavorite } from '../api/queries'
import type { TrackDto } from '../api/types'
import { formatTime } from '../lib/format'
import { currentTrack, usePlayer } from '../player/store'
import { Cover } from './Cover'
import { Dialog } from './Dialog'
import { burst } from '../lib/motion'
import { Icon } from './Icons'

export function FavButton({ track, className = '' }: { track: TrackDto; className?: string }) {
  const map = useFavOverride((s) => s.map)
  const toggle = useToggleFavorite()
  const fav = isFavorite(map, track)
  return (
    <button
      type="button"
      aria-label={fav ? `Remover ${track.title} dos favoritos` : `Favoritar ${track.title}`}
      aria-pressed={fav}
      className={`ib like ${fav ? 'on' : ''} ${className}`}
      onClick={(e) => {
        if (!fav) {
          burst(e.currentTarget)
          e.currentTarget.classList.add('pop')
        }
        toggle.mutate({ track, favorite: !fav })
      }}
    >
      <Icon name="heart" />
    </button>
  )
}

export function AddToPlaylistButton({ track }: { track: TrackDto }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-label={`Adicionar ${track.title} a uma playlist`} className="ib" onClick={() => setOpen(true)}>
        <Icon name="plus" />
      </button>
      {open && <AddDialog track={track} onClose={() => setOpen(false)} />}
    </>
  )
}

function AddDialog({ track, onClose }: { track: TrackDto; onClose: () => void }) {
  const playlists = usePlaylists()
  const { addTracks, create } = usePlaylistActions()
  const [done, setDone] = useState<string | null>(null)
  const [name, setName] = useState('')
  async function add(id: number, label: string) {
    await addTracks.mutateAsync({ id, trackIds: [track.id] })
    setDone(`Adicionada a "${label}".`)
  }
  return (
    <Dialog title="Adicionar à playlist" onClose={onClose}>
      <ul className="flex max-h-60 flex-col overflow-y-auto">
        {playlists.data?.map((p) => (
          <li key={p.id}>
            <button type="button" className="min-h-11 w-full rounded-lg px-2 text-left hover:bg-raised" onClick={() => void add(p.id, p.name)}>{p.name}</button>
          </li>
        ))}
      </ul>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const n = name.trim()
          if (n) void create.mutateAsync(n).then((p) => add(p.id, p.name))
        }}
      >
        <input aria-label="Nova playlist" placeholder="Nova playlist" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3" />
        <button type="submit" className="h-11 rounded-full bg-water px-4 font-semibold text-on-water">Criar</button>
      </form>
      {done && <p role="status" className="mt-2 text-sm text-accent">{done}</p>}
      {(addTracks.isError || create.isError) && <p role="alert" className="mt-2 text-sm text-red-400">Não foi possível salvar.</p>}
    </Dialog>
  )
}

type Props = { track: TrackDto; onPlay: () => void; extra?: React.ReactNode; showCover?: boolean; index?: number }

export function TrackRow({ track, onPlay, extra, showCover = true, index }: Props) {
  const isCurrent = usePlayer((s) => currentTrack(s)?.id === track.id)
  return (
    <div className={`group flex items-center rounded-lg hover:bg-raised ${isCurrent ? 'tr-on' : ''}`}>
      <button type="button" onClick={onPlay} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-2 py-1 text-left">
        {!showCover && <span className="flex w-6 shrink-0 justify-center text-sm tabular-nums text-muted">{index != null && <span className="num">{index + 1}</span>}<span className="eq"><i /><i /><i /></span></span>}
        {showCover && <Cover coverUrl={track.coverUrl} size={96} className="h-11 w-11 shrink-0 rounded-md" />}
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-medium ${isCurrent ? 'text-accent' : ''}`}>{track.title}</span>
          <span className="block truncate text-sm text-muted">{track.artist.name} · {track.album.title}</span>
        </span>
        <span className="hidden shrink-0 text-sm tabular-nums text-muted min-[400px]:block">{formatTime(track.durationMs / 1000)}</span>
      </button>
      <FavButton track={track} />
      <AddToPlaylistButton track={track} />
      {extra}
    </div>
  )
}
