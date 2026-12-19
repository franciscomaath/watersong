import { ApiError } from '../api/client'

export const fieldCls = 'h-12 w-full rounded-lg border border-line bg-raised px-3 text-fg placeholder:text-muted'

/** Mensagem legível de um erro da API (usa o `detail` do ProblemDetail quando existe). */
export function errorText(e: unknown, fallback: string): string {
  if (e instanceof ApiError) return e.problem?.detail ?? fallback
  return 'Sem conexão com o app.'
}
