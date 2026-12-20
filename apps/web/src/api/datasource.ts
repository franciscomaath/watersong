import type {
  DiscoverHomeDto,
  RadioRequest,
  AlbumDetailDto,
  AlbumSummaryDto,
  ArtistDetailDto,
  ArtistSummaryDto,
  FavoriteDto,
  MvpExport,
  MvpImportResultDto,
  Page,
  ProfileDto,
  PlayRequest,
  PlaylistDetailDto,
  PlaylistSummaryDto,
  RecentPlayDto,
  RootDto,
  ScanStatusDto,
  SearchResultDto,
  SetupRequest,
  SetupResultDto,
  SetupStateDto,
  SyncStatusDto,
  SystemSettingsDto,
  TrackDto,
  UserDto,
} from './types'

/**
 * Único ponto de acesso a dados do front. Hoje só existe a implementação HTTP
 * (`httpDataSource`); a implementação local do Android entra na etapa 3.
 * Telas e hooks nunca chamam `fetch`: usam isto via TanStack Query.
 */
export interface DataSource {
  // Sessão
  me(): Promise<UserDto>
  logout(): Promise<void>
  /** Só local: perfis para o seletor "Quem está ouvindo?" (sem senha). */
  profiles(): Promise<ProfileDto[]>
  selectProfile(userId: string, pin?: string | null): Promise<UserDto>
  /** Define, troca ou tira (null) o PIN de um perfil. Só local. */
  setProfilePin(id: string, pin: string | null): Promise<void>

  // Primeira execução e configurações (só locais)
  setupState(): Promise<SetupStateDto>
  completeSetup(body: SetupRequest): Promise<SetupResultDto>
  /** `null` = o usuário cancelou o seletor. */
  pickFolder(): Promise<{ path: string } | null>
  roots(): Promise<RootDto[]>
  addRoot(body: { path: string; label?: string | null }): Promise<RootDto>
  removeRoot(id: number): Promise<void>
  scanRoot(id: number): Promise<ScanStatusDto>
  importMvp(data: MvpExport): Promise<MvpImportResultDto>
  system(): Promise<SystemSettingsDto>
  updateSystem(body: { autostart?: boolean; port?: number }): Promise<SystemSettingsDto>

  // Biblioteca e catálogo
  scanStatus(): Promise<ScanStatusDto>
  startScan(): Promise<ScanStatusDto>
  tracks(sort: 'title' | 'artist' | 'recent', size: number): Promise<Page<TrackDto>>
  albums(sort: 'title' | 'year' | 'recent', size: number): Promise<Page<AlbumSummaryDto>>
  album(id: number): Promise<AlbumDetailDto>
  artists(): Promise<Page<ArtistSummaryDto>>
  artist(id: number): Promise<ArtistDetailDto>
  search(q: string, limit: number): Promise<SearchResultDto>

  // Histórico
  recentPlays(limit: number): Promise<RecentPlayDto[]>
  recordPlay(body: PlayRequest): Promise<{ id: string }>
  /** Envio que sobrevive ao fechamento da página. */
  recordPlayOnUnload(body: PlayRequest): void

  // Favoritos (por trackKey)
  favorites(): Promise<FavoriteDto[]>
  addFavorite(trackKey: string): Promise<void>
  removeFavorite(trackKey: string): Promise<void>

  // Playlists (itens por itemId)
  playlists(): Promise<PlaylistSummaryDto[]>
  playlist(id: string): Promise<PlaylistDetailDto>
  createPlaylist(name: string): Promise<PlaylistSummaryDto>
  renamePlaylist(id: string, name: string): Promise<PlaylistSummaryDto>
  deletePlaylist(id: string): Promise<void>
  addPlaylistTracks(id: string, trackIds: number[]): Promise<PlaylistDetailDto>
  movePlaylistItem(
    id: string,
    itemId: string,
    place: { afterItemId: string | null; beforeItemId: string | null },
  ): Promise<PlaylistDetailDto>
  removePlaylistItem(id: string, itemId: string): Promise<void>

  // Sincronização (etapa 1: sempre `disabled`)
  /** Início vivo: destaque do dia, gêneros, décadas e "Redescubra". */
  discoverHome(): Promise<DiscoverHomeDto>
  /** Próximas faixas parecidas (tocagem infinita) ou, sem sementes, tudo no aleatório. */
  radioNext(body: RadioRequest): Promise<TrackDto[]>
  syncStatus(): Promise<SyncStatusDto>
}
