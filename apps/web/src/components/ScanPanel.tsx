import { useEffect, useRef } from 'react'
import { ApiError } from '../api/client'
import { invalidateCatalog, useScanStatus, useStartScan } from '../api/queries'
import { Icon } from './Icons'

/** Botão "Ler biblioteca": dispara o scan, mostra o progresso e atualiza o catálogo no fim. */
export function ScanPanel({ compact = false }: { compact?: boolean }) {
  const status = useScanStatus()
  const start = useStartScan()
  const st = status.data
  const running = st?.state === 'running'
  const wasRunning = useRef(false)

  useEffect(() => {
    if (running) {
      wasRunning.current = true
    } else if (wasRunning.current) {
      wasRunning.current = false
      invalidateCatalog()
    }
  }, [running])

  const error = start.error instanceof ApiError ? 'Não foi possível iniciar a leitura.' : start.error ? 'Sem conexão com o servidor.' : null
  const done = start.isSuccess && st && !running

  return (
    <div className={`flex flex-col gap-2 ${compact ? '' : 'rounded-xl bg-raised p-4'}`}>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={running || start.isPending} onClick={() => start.mutate()} className="inline-flex h-11 items-center gap-2 rounded-full bg-water px-5 font-bold text-on-water disabled:opacity-60">
          <Icon name="lib" />
          {running ? 'Lendo…' : 'Ler biblioteca'}
        </button>
        {running && st && (
          <p role="status" className="text-sm text-muted">
            {st.filesSeen} arquivos vistos, {st.filesProcessed} novos ou alterados
          </p>
        )}
      </div>
      {done && st.state === 'idle' && (
        <p role="status" className="text-sm">{st.filesProcessed} {st.filesProcessed === 1 ? 'nova' : 'novas'}, {st.errors} {st.errors === 1 ? 'erro' : 'erros'}{st.lastError ? ` (${st.lastError})` : ''}.</p>
      )}
      {st?.state === 'failed' && <p role="alert" className="text-sm text-red-400">A leitura falhou{st.lastError ? `: ${st.lastError}` : '.'}</p>}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </div>
  )
}
