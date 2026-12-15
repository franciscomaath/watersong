import { useMutation, useQuery } from '@tanstack/react-query'
import { api, ApiError } from './client'
import { queryClient } from './queryClient'
import type { Page, RecentPlayDto, TrackDto, UserDto } from './types'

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
