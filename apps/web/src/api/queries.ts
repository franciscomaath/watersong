import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { ApiError } from './client'
import { queryClient } from './queryClient'
import { dataSource } from './source'
import type {
  MvpExport,
  PlayRequest,
  SetupRequest,
  SetupStateDto,
  TrackDto,
} from './types'

// Toda a leitura/escrita passa por `dataSource` (interface DataSource); aqui só entra o TanStack Query.

export const meKey = ['me'] as const
export const setupKey = ['setup', 'state'] as const

/** `null` = sem sessão (401). */
export function useMe() {
  return useQuery({
    queryKey: meKey,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      try {
        return await dataSource.me()
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null
        throw e
      }
    },
  })
}

/** Resultado de GET /api/setup/state: `remote` = 403 (acesso de fora, sem Configurações). */
export type SetupInfo = { remote: true } | { remote: false; state: SetupStateDto }

export function useSetupState() {
  return useQuery({
    queryKey: setupKey,
    staleTime: Infinity,
    retry: false,
    queryFn: async (): Promise<SetupInfo> => {
      try {
        return { remote: false, state: await dataSource.setupState() }
      } catch (e) {
        if (e instanceof ApiError) {
          if (e.status === 403) return { remote: true }
          // API sem rota de setup (ex.: versão antiga): segue para o login.
          return { remote: false, state: { completed: true, hasRoots: true, hasProfiles: true } }
        }
        throw e
      }
    },
  })
}

/** Perfis do seletor (local e remoto). */
export function useProfiles() {
  return useQuery({
    queryKey: profilesKey,
    retry: false,
    queryFn: () => dataSource.profiles(),
  })
}

export const profilesKey = ['auth', 'profiles'] as const

export function useSetProfilePin() {
  return useMutation({
    mutationFn: (v: { id: string; pin: string | null }) => dataSource.setProfilePin(v.id, v.pin),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profilesKey }),
  })
}

export function useSelectProfile() {
  return useMutation({
    mutationFn: (v: { userId: string; pin?: string | null }) => dataSource.selectProfile(v.userId, v.pin),
    onSuccess: (user) => {
      queryClient.setQueryData(meKey, user)
    },
  })
}

export async function logout() {
  try {
    await dataSource.logout()
  } finally {
    clearSession()
  }
}

/** Esquece tudo do usuário atual e volta para o login. */
export function clearSession() {
  queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' && q.queryKey[0] !== 'setup' })
  queryClient.setQueryData(meKey, null)
}

export const recentPlaysKey = ['plays', 'recent'] as const

export function useDiscoverHome() {
  return useQuery({ queryKey: ['discover', 'home'], queryFn: () => dataSource.discoverHome(), staleTime: 5 * 60_000 })
}

export function useRecentPlays(limit = 20) {
  return useQuery({
    queryKey: [...recentPlaysKey, limit],
    queryFn: () => dataSource.recentPlays(limit),
  })
}

export function recordPlay(body: PlayRequest) {
  return dataSource.recordPlay(body).then(() => queryClient.invalidateQueries({ queryKey: recentPlaysKey }))
}

export function recordPlayOnUnload(body: PlayRequest) {
  dataSource.recordPlayOnUnload(body)
}

/** Confere a sessão (usado quando o áudio falha): 401 manda para o login. */
export function checkSession() {
  dataSource.me().catch((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) queryClient.setQueryData(meKey, null)
  })
}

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
    queryFn: () => dataSource.search(term, 10),
  })
}

export function useAlbums(sort: 'title' | 'year' | 'recent' = 'title', size = 50) {
  return useQuery({ queryKey: ['albums', sort, size], queryFn: () => dataSource.albums(sort, size) })
}
export function albumQuery(id: number) {
  return { queryKey: ['album', id], queryFn: () => dataSource.album(id) }
}
export function useAlbum(id: number) {
  return useQuery({ ...albumQuery(id), enabled: Number.isFinite(id) })
}
export function useArtists() {
  return useQuery({ queryKey: ['artists'], queryFn: () => dataSource.artists() })
}
export function useArtist(id: number) {
  return useQuery({ queryKey: ['artist', id], enabled: Number.isFinite(id), queryFn: () => dataSource.artist(id) })
}
export function useFavorites() {
  return useQuery({ queryKey: ['favorites'], queryFn: () => dataSource.favorites() })
}
export function usePlaylists() {
  return useQuery({ queryKey: ['playlists'], queryFn: () => dataSource.playlists() })
}
export function usePlaylist(id: string) {
  return useQuery({ queryKey: ['playlist', id], enabled: id.length > 0, queryFn: () => dataSource.playlist(id) })
}

/** Favoritos otimistas por trackKey: o coração muda na hora, em qualquer tela. */
export const useFavOverride = create<{ map: Record<string, boolean> }>(() => ({ map: {} }))
export function isFavorite(map: Record<string, boolean>, t: Pick<TrackDto, 'trackKey' | 'favorite'>) {
  return map[t.trackKey] ?? t.favorite
}

export function useToggleFavorite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ trackKey, favorite }: { trackKey: string; favorite: boolean }) =>
      favorite ? dataSource.addFavorite(trackKey) : dataSource.removeFavorite(trackKey),
    onMutate: ({ trackKey, favorite }) =>
      useFavOverride.setState((s) => ({ map: { ...s.map, [trackKey]: favorite } })),
    onError: (_e, { trackKey, favorite }) =>
      useFavOverride.setState((s) => ({ map: { ...s.map, [trackKey]: !favorite } })),
    onSettled: () => qc.invalidateQueries({ queryKey: ['favorites'] }),
  })
}

export function usePlaylistActions() {
  const qc = useQueryClient()
  const refresh = (id?: string) => {
    void qc.invalidateQueries({ queryKey: ['playlists'] })
    if (id !== undefined) void qc.invalidateQueries({ queryKey: ['playlist', id] })
  }
  return {
    create: useMutation({
      mutationFn: (name: string) => dataSource.createPlaylist(name),
      onSuccess: () => refresh(),
    }),
    rename: useMutation({
      mutationFn: ({ id, name }: { id: string; name: string }) => dataSource.renamePlaylist(id, name),
      onSuccess: (_d, v) => refresh(v.id),
    }),
    remove: useMutation({
      mutationFn: (id: string) => dataSource.deletePlaylist(id),
      onSuccess: () => refresh(),
    }),
    addTracks: useMutation({
      mutationFn: ({ id, trackIds }: { id: string; trackIds: number[] }) => dataSource.addPlaylistTracks(id, trackIds),
      onSuccess: (_d, v) => refresh(v.id),
    }),
    moveItem: useMutation({
      mutationFn: ({ id, itemId, afterItemId, beforeItemId }: { id: string; itemId: string; afterItemId: string | null; beforeItemId: string | null }) =>
        dataSource.movePlaylistItem(id, itemId, { afterItemId, beforeItemId }),
      onSuccess: (_d, v) => refresh(v.id),
    }),
    removeItem: useMutation({
      mutationFn: ({ id, itemId }: { id: string; itemId: string }) => dataSource.removePlaylistItem(id, itemId),
      onSuccess: (_d, v) => refresh(v.id),
    }),
  }
}

/** Estado do scan; consulta a cada 1,5 s enquanto `running`. */
export function useScanStatus() {
  return useQuery({
    queryKey: ['scan'],
    queryFn: () => dataSource.scanStatus(),
    staleTime: 0,
    refetchInterval: (q) => (q.state.data?.state === 'running' ? 1500 : false),
  })
}

export function useStartScan() {
  return useMutation({
    mutationFn: () => dataSource.startScan(),
    onSuccess: (st) => queryClient.setQueryData(['scan'], st),
  })
}

/** Catálogo: tudo que o scan ou a mudança de pastas pode alterar. */
export function invalidateCatalog() {
  for (const k of ['albums', 'album', 'artists', 'artist', 'search', 'tracks', 'recent', 'plays', 'favorites', 'playlists', 'playlist', 'roots']) {
    void queryClient.invalidateQueries({ queryKey: [k] })
  }
}

// ---- Configurações (só locais) ----

export const rootsKey = ['roots'] as const

export function useRoots() {
  return useQuery({ queryKey: rootsKey, queryFn: () => dataSource.roots() })
}

export function usePickFolder() {
  return useMutation({ mutationFn: () => dataSource.pickFolder() })
}

export function useRootActions() {
  const qc = useQueryClient()
  const after = () => {
    void qc.invalidateQueries({ queryKey: rootsKey })
    invalidateCatalog()
  }
  return {
    add: useMutation({
      mutationFn: (body: { path: string; label?: string | null }) => dataSource.addRoot(body),
      onSuccess: () => {
        after()
        void qc.invalidateQueries({ queryKey: ['scan'] })
      },
    }),
    remove: useMutation({ mutationFn: (id: number) => dataSource.removeRoot(id), onSuccess: after }),
    scan: useMutation({
      mutationFn: (id: number) => dataSource.scanRoot(id),
      onSuccess: (st) => queryClient.setQueryData(['scan'], st),
    }),
  }
}

export function useSystemSettings() {
  return useQuery({ queryKey: ['settings', 'system'], queryFn: () => dataSource.system() })
}

export function useUpdateSystem() {
  return useMutation({
    mutationFn: (body: { autostart?: boolean; port?: number }) => dataSource.updateSystem(body),
    onSuccess: (data) => queryClient.setQueryData(['settings', 'system'], data),
  })
}

export function useImportMvp() {
  return useMutation({
    mutationFn: (data: MvpExport) => dataSource.importMvp(data),
    onSuccess: () => invalidateCatalog(),
  })
}

export function useSyncStatus() {
  return useQuery({ queryKey: ['sync', 'status'], queryFn: () => dataSource.syncStatus(), retry: false })
}

export function useCompleteSetup() {
  return useMutation({
    mutationFn: (body: SetupRequest) => dataSource.completeSetup(body),
    onSuccess: (res) => {
      queryClient.setQueryData(meKey, res.user)
      queryClient.setQueryData(['scan'], res.scan)
    },
  })
}
