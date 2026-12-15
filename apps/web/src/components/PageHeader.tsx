import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { BackIcon } from './Icons'

export function BackButton() {
  const navigate = useNavigate()
  return (
    <button type="button" aria-label="Voltar" className="flex h-11 w-11 items-center justify-center rounded-full bg-raised" onClick={() => void navigate(-1)}>
      <BackIcon />
    </button>
  )
}

export function Status({ query, children }: { query: { isPending: boolean; isError: boolean }; children: ReactNode }) {
  if (query.isPending) return <p className="p-4 text-muted" role="status">Carregando…</p>
  if (query.isError) return <p className="p-4 text-red-400" role="alert">Não foi possível carregar. Tente de novo.</p>
  return <>{children}</>
}
