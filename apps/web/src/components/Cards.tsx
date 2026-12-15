import { useQueryClient } from '@tanstack/react-query'
import type { PointerEvent } from 'react'
import { api } from '../api/client'
import type { AlbumDetailDto } from '../api/types'
import { usePlayer } from '../player/store'
import type { AlbumSummaryDto, ArtistSummaryDto, PlaylistSummaryDto } from '../api/types'
import { Cover } from './Cover'
import { Icon } from './Icons'
import { TLink } from './TLink'

function spot(e: PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
  e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
}

export function AlbumCard({ album }: { album: AlbumSummaryDto }) {
  const qc = useQueryClient()
  const playQueue = usePlayer((st) => st.playQueue)
  const onPlay = () =>
    void qc.fetchQuery({ queryKey: ['album', album.id], queryFn: () => api.get<AlbumDetailDto>(`/albums/${album.id}`) }).then((a) => playQueue(a.tracks, 0, 'album'))
  return (
    <div className="card rise" onPointerMove={spot}>
      <TLink to={`/album/${album.id}`} className="block min-w-0">
        <Cover coverUrl={album.coverUrl} size={300} className="cd-cv w-full rounded-lg" />
        <span className="mt-2 block truncate font-bold">{album.title}</span>
        <span className="block truncate text-sm text-muted">{album.artist.name}{album.year ? ` · ${album.year}` : ''}</span>
      </TLink>
      {(
        <button type="button" aria-label={`Tocar ${album.title}`} className="play-big card-play bg-water text-on-water" onClick={onPlay}>
          <Icon name="play" />
        </button>
      )}
    </div>
  )
}

export function ArtistCard({ artist }: { artist: ArtistSummaryDto }) {
  return (
    <div className="card rise text-center" onPointerMove={spot}>
      <TLink to={`/artist/${artist.id}`} className="block min-w-0">
        <Cover coverUrl={artist.coverUrl} size={300} className="cd-cv w-full rounded-full" />
        <span className="mt-2 block truncate font-bold">{artist.name}</span>
        <span className="block truncate text-sm text-muted">{artist.albumCount} álbuns</span>
      </TLink>
    </div>
  )
}

/** Mosaico de até 4 capas (contrato: `coverUrls`). */
export function PlaylistMosaic({ urls, className = '' }: { urls: string[]; className?: string }) {
  const shown = urls.slice(0, 4)
  if (shown.length < 4) return <Cover coverUrl={shown[0] ?? null} size={300} className={className} />
  return (
    <div data-cover="" className={`grid aspect-square shrink-0 grid-cols-2 overflow-hidden ${className}`}>
      {shown.map((u) => <Cover key={u} coverUrl={u} size={96} className="h-full w-full" />)}
    </div>
  )
}

export function PlaylistCard({ playlist }: { playlist: PlaylistSummaryDto }) {
  return (
    <div className="card rise" onPointerMove={spot}>
      <TLink to={`/playlist/${playlist.id}`} className="block min-w-0">
        <PlaylistMosaic urls={playlist.coverUrls} className="cd-cv w-full rounded-lg" />
        <span className="mt-2 block truncate font-bold">{playlist.name}</span>
        <span className="block truncate text-sm text-muted">{playlist.trackCount} faixas</span>
      </TLink>
    </div>
  )
}

export const grid = 'grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-4'
