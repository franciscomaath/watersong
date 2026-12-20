import { api } from './client'
import type { DataSource } from './datasource'
import type { PlayRequest, RootDto } from './types'

const enc = encodeURIComponent

/** Implementação HTTP: fala com `/api/**` do app Windows (mesma origem). */
export const httpDataSource: DataSource = {
  me: () => api.get('/me'),
  logout: () => api.post('/auth/logout'),
  profiles: () => api.get('/auth/profiles'),
  selectProfile: (userId, pin) => api.post('/auth/select', pin ? { userId, pin } : { userId }),
  setProfilePin: (id, pin) => api.put(`/settings/profiles/${id}/pin`, { pin }),

  setupState: () => api.get('/setup/state'),
  completeSetup: (body) => api.post('/setup', body),
  pickFolder: async () => {
    const res = await api.post<{ path: string } | undefined>('/settings/roots/pick')
    return res ?? null // 204 = cancelou
  },
  roots: () => api.get<RootDto[]>('/settings/roots'),
  addRoot: (body) => api.post('/settings/roots', body),
  removeRoot: (id) => api.delete(`/settings/roots/${id}`),
  scanRoot: (id) => api.post(`/settings/roots/${id}/scan`),
  importMvp: (data) => api.post('/settings/import/mvp', data),
  system: () => api.get('/settings/system'),
  updateSystem: (body) => api.patch('/settings/system', body),

  scanStatus: () => api.get('/library/scan/status'),
  startScan: () => api.post('/library/scan'),
  tracks: (sort, size) => api.get(`/tracks?page=0&size=${size}&sort=${sort}`),
  albums: (sort, size) => api.get(`/albums?page=0&size=${size}&sort=${sort}`),
  album: (id) => api.get(`/albums/${id}`),
  artists: () => api.get('/artists?page=0&size=200'),
  artist: (id) => api.get(`/artists/${id}`),
  search: (q, limit) => api.get(`/search?q=${enc(q)}&limit=${limit}`),

  recentPlays: (limit) => api.get(`/plays/recent?limit=${limit}`),
  recordPlay: (body) => api.post('/plays', body),
  recordPlayOnUnload: (body: PlayRequest) => {
    const blob = new Blob([JSON.stringify(body)], { type: 'application/json' })
    navigator.sendBeacon('/api/plays', blob)
  },

  favorites: () => api.get('/favorites'),
  addFavorite: (trackKey) => api.put(`/favorites/${enc(trackKey)}`),
  removeFavorite: (trackKey) => api.delete(`/favorites/${enc(trackKey)}`),

  playlists: () => api.get('/playlists'),
  playlist: (id) => api.get(`/playlists/${enc(id)}`),
  createPlaylist: (name) => api.post('/playlists', { name }),
  renamePlaylist: (id, name) => api.patch(`/playlists/${enc(id)}`, { name }),
  deletePlaylist: (id) => api.delete(`/playlists/${enc(id)}`),
  addPlaylistTracks: (id, trackIds) => api.post(`/playlists/${enc(id)}/items`, { trackIds }),
  movePlaylistItem: (id, itemId, place) => api.patch(`/playlists/${enc(id)}/items/${enc(itemId)}`, place),
  removePlaylistItem: (id, itemId) => api.delete(`/playlists/${enc(id)}/items/${enc(itemId)}`),

  discoverHome: () => api.get('/discover/home'),
  radioNext: (body) => api.post('/radio/next', body),
  syncStatus: () => api.get('/sync/status'),
}

