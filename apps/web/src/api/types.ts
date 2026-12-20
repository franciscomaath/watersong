// Tipos espelhando exatamente docs/api-contract.md (v2).
// IDs do catálogo (faixa, álbum, artista, pasta) são number; usuário, playlist, item, favorito e play são string (UUID).

export type UserDto = { id: string; username: string; displayName: string; localAccess: boolean }

export type ArtistRef = { id: number; name: string }
export type AlbumRef = { id: number; title: string }

export type TrackDto = {
  id: number
  trackKey: string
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

/** Cópia guardada em favoritos, itens de playlist e plays (mostra o item mesmo sem o arquivo). */
export type TrackSnapshot = {
  trackKey: string
  title: string
  artistName: string
  albumTitle: string | null
  durationMs: number | null
}

/** Item que referencia uma trackKey: `available: false` e `track: null` = "não está neste aparelho". */
export type ResolvedTrack = TrackSnapshot & { available: boolean; track: TrackDto | null }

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
  id: string
  name: string
  createdAt: string
  updatedAt: string
  trackCount: number
  availableCount: number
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

export type RecentPlayDto = ResolvedTrack & { playedAt: string; source: PlaySource }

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
export type FavoriteDto = ResolvedTrack & { id: string; addedAt: string }
export type PlaylistItemDto = ResolvedTrack & { id: string; position: string }
export type PlaylistDetailDto = PlaylistSummaryDto & { items: PlaylistItemDto[] }

export type ScanStatusDto = {
  state: 'idle' | 'running' | 'failed'
  rootId: number | null
  startedAt: string | null
  finishedAt: string | null
  filesSeen: number
  filesProcessed: number
  filesSkipped: number
  filesRemoved: number
  errors: number
  lastError: string | null
}

export type RootDto = {
  id: number
  path: string
  label: string
  enabled: boolean
  status: 'online' | 'offline'
  lastScanAt: string | null
  trackCount: number
}

export type SystemSettingsDto = {
  autostart: boolean
  port: number
  version: string
  dataDir: string
  restartRequired: boolean
}

export type SetupStateDto = { completed: boolean; hasRoots: boolean; hasProfiles: boolean }

export type SetupRequest = {
  roots: { path: string; label: string | null }[]
  profiles: { username: string; displayName: string; pin: string | null }[]
}

export type SetupResultDto = { user: UserDto; scan: ScanStatusDto }

export type SyncStatusDto = {
  state: 'disabled' | 'idle' | 'running' | 'offline' | 'error'
  hubUrl: string | null
  connected: boolean
  deviceId: string | null
  lastSyncAt: string | null
  pending: number
  lastError: string | null
  nextAttemptAt: string | null
}

export type ProfileDto = { id: string; username: string; displayName: string; hasPin: boolean }

/** Arquivo gerado por scripts/export-mvp.ps1; enviado como veio. */
export type MvpExport = { format: 'watersong-mvp-export'; version: 1 } & Record<string, unknown>
export type MvpImportResultDto = {
  imported: { favorites: number; playlists: number; playlistItems: number; plays: number }
  skippedUsers: string[]
}

/** GET /api/discover/home (contrato §3.10). */
export type DiscoverHomeDto = {
  date: string
  featured: AlbumSummaryDto | null
  genres: { name: string; trackCount: number; albums: AlbumSummaryDto[] }[]
  decades: { decade: number; trackCount: number; albums: AlbumSummaryDto[] }[]
  rediscover: AlbumSummaryDto[]
}

/** POST /api/radio/next. */
export type RadioRequest = {
  seedTrackKeys: string[]
  excludeTrackKeys: string[]
  genre: string | null
  decade: number | null
  limit: number
}
