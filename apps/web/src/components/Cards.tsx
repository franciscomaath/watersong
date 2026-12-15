import { Link } from 'react-router'
import type { AlbumSummaryDto, ArtistSummaryDto, PlaylistSummaryDto } from '../api/types'
import { Cover } from './Cover'

export function AlbumCard({ album }: { album: AlbumSummaryDto }) {
  return (
    <Link to={`/album/${album.id}`} className="block min-w-0">
      <Cover coverUrl={album.coverUrl} size={300} className="w-full rounded-lg" />
      <span className="mt-1 block truncate font-medium">{album.title}</span>
      <span className="block truncate text-sm text-muted">{album.artist.name}{album.year ? ` · ${album.year}` : ''}</span>
    </Link>
  )
}

export function ArtistCard({ artist }: { artist: ArtistSummaryDto }) {
  return (
    <Link to={`/artist/${artist.id}`} className="block min-w-0 text-center">
      <Cover coverUrl={artist.coverUrl} size={300} className="w-full rounded-full" />
      <span className="mt-1 block truncate font-medium">{artist.name}</span>
      <span className="block truncate text-sm text-muted">{artist.albumCount} álbuns</span>
    </Link>
  )
}

/** Mosaico de até 4 capas (contrato: `coverUrls`). */
export function PlaylistMosaic({ urls, className = '' }: { urls: string[]; className?: string }) {
  const shown = urls.slice(0, 4)
  if (shown.length < 4) return <Cover coverUrl={shown[0] ?? null} size={300} className={className} />
  return (
    <div className={`grid aspect-square grid-cols-2 overflow-hidden ${className}`}>
      {shown.map((u) => <Cover key={u} coverUrl={u} size={96} className="h-full w-full" />)}
    </div>
  )
}

export function PlaylistCard({ playlist }: { playlist: PlaylistSummaryDto }) {
  return (
    <Link to={`/playlist/${playlist.id}`} className="block min-w-0">
      <PlaylistMosaic urls={playlist.coverUrls} className="w-full rounded-lg" />
      <span className="mt-1 block truncate font-medium">{playlist.name}</span>
      <span className="block truncate text-sm text-muted">{playlist.trackCount} faixas</span>
    </Link>
  )
}

export const grid = 'grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-4'
