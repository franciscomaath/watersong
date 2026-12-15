// Tipos espelhando exatamente docs/api-contract.md (v1).

export type UserDto = { id: number; username: string; displayName: string }

export type ArtistRef = { id: number; name: string }
export type AlbumRef = { id: number; title: string }

export type TrackDto = {
  id: number
  title: string
  artist: ArtistRef
  album: AlbumRef
  trackNo: number | null
  discNo: number | null
  durationMs: number
  genre: string | null
  year: number | null
  format: string
  bitrate: number
  sampleRate: number
  bitDepth: number | null
  coverUrl: string | null
  streamUrl: string
  favorite: boolean
}

export type AlbumSummaryDto = {
  id: number
  title: string
  artist: ArtistRef
  year: number | null
  trackCount: number
  durationMs: number
  coverUrl: string | null
}

export type ArtistSummaryDto = {
  id: number
  name: string
  albumCount: number
  trackCount: number
  coverUrl: string | null
}

export type PlaylistSummaryDto = {
  id: number
  name: string
  createdAt: string
  trackCount: number
  durationMs: number
  coverUrls: string[]
}

export type Page<T> = { items: T[]; page: number; size: number; total: number }

export type PlaySource = 'album' | 'playlist' | 'search' | 'artist' | 'queue'

export type PlayRequest = {
  trackId: number
  source: PlaySource
  startedAt?: string
  playedMs: number
}

export type RecentPlayDto = { playedAt: string; source: PlaySource; track: TrackDto }

export type ProblemDetail = {
  type?: string
  title?: string
  status: number
  detail?: string
  instance?: string
  errors?: Record<string, string>
}

export type AlbumDetailDto = AlbumSummaryDto & { tracks: TrackDto[] }
export type ArtistDetailDto = ArtistSummaryDto & { albums: AlbumSummaryDto[]; tracks: TrackDto[] }
export type SearchResultDto = {
  artists: ArtistSummaryDto[]
  albums: AlbumSummaryDto[]
  tracks: TrackDto[]
}
export type FavoriteDto = { addedAt: string; track: TrackDto }
export type PlaylistDetailDto = PlaylistSummaryDto & {
  tracks: { position: number; track: TrackDto }[]
}
export type ScanStatusDto = {
  state: 'idle' | 'running' | 'failed'
  startedAt: string | null
  finishedAt: string | null
  filesSeen: number
  filesProcessed: number
  filesSkipped: number
  errors: number
  lastError: string | null
}
