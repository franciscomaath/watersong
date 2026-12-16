import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { usePickFolder } from '../api/queries'
import { errorText, fieldCls } from '../lib/forms'
import { Icon } from './Icons'

/**
 * "Escolher pasta": abre o seletor nativo do Windows (POST /settings/roots/pick).
 * Se o seletor não puder abrir (503), oferece digitar o caminho.
 */
export function AddFolder({ onPath, busy = false, label = 'Escolher pasta' }: { onPath: (path: string) => void; busy?: boolean; label?: string }) {
  const pick = usePickFolder()
  const [manual, setManual] = useState(false)
  const [path, setPath] = useState('')

  function choose() {
    pick.mutate(undefined, {
      onSuccess: (res) => {
        if (res) onPath(res.path)
      },
      onError: (e) => {
        if (e instanceof ApiError && e.status === 503) setManual(true)
      },
    })
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const p = path.trim()
    if (p) {
      onPath(p)
      setPath('')
    }
  }

  const err = pick.error
  const message =
    err instanceof ApiError && err.status === 503
      ? 'O seletor de pastas não abriu. Digite o caminho da pasta.'
      : err instanceof ApiError && err.status === 409
        ? 'Já existe um seletor aberto no computador.'
        : err
          ? errorText(err, 'Não foi possível escolher a pasta.')
          : null

  return (
    <div className="flex flex-col gap-2">
      <button type="button" disabled={pick.isPending || busy} onClick={choose} className="inline-flex h-11 items-center gap-2 self-start rounded-full bg-water px-5 font-bold text-on-water disabled:opacity-60">
        <Icon name="folder" />
        {pick.isPending ? 'Aguardando a escolha no computador…' : label}
      </button>
      {manual && (
        <form onSubmit={submit} className="flex gap-2">
          <input aria-label="Caminho da pasta" className={fieldCls} placeholder="D:\Musicas" value={path} onChange={(e) => setPath(e.target.value)} />
          <button type="submit" disabled={busy} className="h-12 shrink-0 rounded-full bg-raised px-4 font-semibold">Adicionar</button>
        </form>
      )}
      {message && <p role="alert" className="text-sm text-red-400">{message}</p>}
    </div>
  )
}
