import { useMutation, useQuery } from '@tanstack/react-query'
import { api, ApiError } from './client'
import { queryClient } from './queryClient'
import type { Page, RecentPlayDto, ScanStatusDto, TrackDto, UserDto } from './types'

export const meKey = ['me'] as const

/** `null` = sem sessão (401). */
export function useMe() {
  return useQuery({
    queryKey: meKey,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      try {
        return await api.get<UserDto>('/me')
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null
        throw e
      }
    },
  })
}

export function useLogin() {
  return useMutation({
    mutationFn: (body: { username: string; password: string }) =>
      api.post<UserDto>('/auth/login', body),
    onSuccess: (user) => {
      queryClient.setQueryData(meKey, user)
    },
  })
}

export async function logout() {
  try {
    await api.post<void>('/auth/logout')
  } finally {
    clearSession()
  }
}

/** Esquece tudo do usuário atual e volta para o login. */
export function clearSession() {
  queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
  queryClient.setQueryData(meKey, null)
}

export const recentPlaysKey = ['plays', 'recent'] as const

export function useRecentPlays(limit = 20) {
  return useQuery({
    queryKey: [...recentPlaysKey, limit],
    queryFn: () => api.get<RecentPlayDto[]>(`/plays/recent?limit=${limit}`),
  })
}

export function useTracks(sort: 'title' | 'artist' | 'recent' = 'title', size = 50) {
  return useQuery({
    queryKey: ['tracks', sort, size],
    queryFn: () => api.get<Page<TrackDto>>(`/tracks?page=0&size=${size}&sort=${sort}`),
  })
}

import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import type {
  AlbumDetailDto,
  AlbumSummaryDto,
  ArtistDetailDto,
  ArtistSummaryDto,
  FavoriteDto,
  PlaylistDetailDto,
  PlaylistSummaryDto,
  SearchResultDto,
} from './types'

export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function useSearch(q: string) {
  const term = q.trim()
  return useQuery({
    queryKey: ['search', term],
    enabled: term.length > 0,
    queryFn: () => api.get<SearchResultDto>(`/search?q=${encodeURIComponent(term)}&limit=10`),
  })
}

export function useAlbums(sort: 'title' | 'year' | 'recent' = 'title', size = 50) {
  return useQuery({
    queryKey: ['albums', sort, size],
    queryFn: () => api.get<Page<AlbumSummaryDto>>(`/albums?page=0&size=${size}&sort=${sort}`),
  })
}
export function useAlbum(id: number) {
  return useQuery({ queryKey: ['album', id], enabled: Number.isFinite(id), queryFn: () => api.get<AlbumDetailDto>(`/albums/${id}`) })
}
export function useArtists() {
  return useQuery({
    queryKey: ['artists'],
    queryFn: () => api.get<Page<ArtistSummaryDto>>('/artists?page=0&size=200'),
  })
}
export function useArtist(id: number) {
  return useQuery({ queryKey: ['artist', id], enabled: Number.isFinite(id), queryFn: () => api.get<ArtistDetailDto>(`/artists/${id}`) })
}
export function useFavorites() {
  return useQuery({ queryKey: ['favorites'], queryFn: () => api.get<FavoriteDto[]>('/favorites') })
}
export function usePlaylists() {
  return useQuery({ queryKey: ['playlists'], queryFn: () => api.get<PlaylistSummaryDto[]>('/playlists') })
}
export function usePlaylist(id: number) {
  return useQuery({ queryKey: ['playlist', id], enabled: Number.isFinite(id), queryFn: () => api.get<PlaylistDetailDto>(`/playlists/${id}`) })
}

/** Favoritos otimistas: o coração muda na hora, em qualquer tela. */
export const useFavOverride = create<{ map: Record<number, boolean> }>(() => ({ map: {} }))
export function isFavorite(map: Record<number, boolean>, t: TrackDto) {
  return map[t.id] ?? t.favorite
}

export function useToggleFavorite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ track, favorite }: { track: TrackDto; favorite: boolean }) =>
      favorite ? api.put<void>(`/favorites/${track.id}`) : api.delete<void>(`/favorites/${track.id}`),
    onMutate: ({ track, favorite }) =>
      useFavOverride.setState((s) => ({ map: { ...s.map, [track.id]: favorite } })),
    onError: (_e, { track, favorite }) =>
      useFavOverride.setState((s) => ({ map: { ...s.map, [track.id]: !favorite } })),
    onSettled: () => qc.invalidateQueries({ queryKey: ['favorites'] }),
  })
}

export function usePlaylistActions() {
  const qc = useQueryClient()
  const refresh = (id?: number) => {
    void qc.invalidateQueries({ queryKey: ['playlists'] })
    if (id !== undefined) void qc.invalidateQueries({ queryKey: ['playlist', id] })
  }
  return {
    create: useMutation({
      mutationFn: (name: string) => api.post<PlaylistSummaryDto>('/playlists', { name }),
      onSuccess: () => refresh(),
    }),
    rename: useMutation({
      mutationFn: ({ id, name }: { id: number; name: string }) =>
        api.patch<PlaylistSummaryDto>(`/playlists/${id}`, { name }),
      onSuccess: (_d, v) => refresh(v.id),
    }),
    remove: useMutation({
      mutationFn: (id: number) => api.delete<void>(`/playlists/${id}`),
      onSuccess: () => refresh(),
    }),
    addTracks: useMutation({
      mutationFn: ({ id, trackIds }: { id: number; trackIds: number[] }) =>
        api.post<PlaylistDetailDto>(`/playlists/${id}/tracks`, { trackIds }),
      onSuccess: (_d, v) => refresh(v.id),
    }),
    removeTrack: useMutation({
      mutationFn: ({ id, position }: { id: number; position: number }) =>
        api.delete<void>(`/playlists/${id}/tracks/${position}`),
      onSuccess: (_d, v) => refresh(v.id),
    }),
  }
}

/** Estado do scan; consulta a cada 1,5 s enquanto `running`. */
export function useScanStatus() {
  return useQuery({
    queryKey: ['scan'],
    queryFn: () => api.get<ScanStatusDto>('/library/scan/status'),
    staleTime: 0,
    refetchInterval: (q) => (q.state.data?.state === 'running' ? 1500 : false),
  })
}

export function useStartScan() {
  return useMutation({
    mutationFn: () => api.post<ScanStatusDto>('/library/scan'),
    onSuccess: (st) => queryClient.setQueryData(['scan'], st),
  })
}

/** Catálogo: tudo que o scan pode mudar. */
export function invalidateCatalog() {
  for (const k of ['albums', 'album', 'artists', 'artist', 'search', 'tracks', 'recent']) {
    void queryClient.invalidateQueries({ queryKey: [k] })
  }
}
