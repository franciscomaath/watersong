import type { ProblemDetail } from './types'

export class ApiError extends Error {
  status: number
  problem: ProblemDetail | null
  /** Segundos do cabeçalho Retry-After (429), quando houver. */
  retryAfter: number | null
  constructor(status: number, problem: ProblemDetail | null, retryAfter: number | null = null) {
    super(problem?.detail ?? problem?.title ?? `HTTP ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.problem = problem
    this.retryAfter = retryAfter
  }
}

type UnauthorizedHandler = () => void
let onUnauthorized: UnauthorizedHandler = () => {}

/** Chamado em qualquer 401 (exceto no seletor de perfil): o app volta para a tela de login. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler) {
  onUnauthorized = handler
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    let problem: ProblemDetail | null = null
    try {
      problem = (await res.json()) as ProblemDetail
    } catch {
      // corpo sem JSON
    }
    if (res.status === 401 && path !== '/auth/select') onUnauthorized()
    const ra = Number(res.headers.get('Retry-After'))
    throw new ApiError(res.status, problem, Number.isFinite(ra) && ra > 0 ? ra : null)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: <T>(path: string) => request<T>('DELETE', path),
}
