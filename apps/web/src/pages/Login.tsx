import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { useLogin } from '../api/queries'
import { Logo } from '../components/Icons'

const field = 'h-12 w-full rounded-lg border border-line bg-raised px-3 text-fg placeholder:text-muted'

export default function Login() {
  const login = useLogin()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    login.mutate({ username: username.trim(), password })
  }

  const err = login.error
  const message =
    err instanceof ApiError
      ? err.status === 401
        ? 'Usuário ou senha incorretos.'
        : err.status === 400
          ? 'Preencha usuário e senha.'
          : 'Não foi possível entrar. Tente de novo.'
      : err
        ? 'Sem conexão com o servidor.'
        : null

  return (
    <main className="flex min-h-full items-center justify-center p-6">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4">
        <div className="flex flex-col items-center gap-3 pb-4">
          <Logo size={64} />
          <h1 className="text-3xl font-extrabold tracking-tight">Watersong</h1>
        </div>
        <label className="flex flex-col gap-1 text-sm text-muted">
          Usuário
          <input className={field} autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} required />
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted">
          Senha
          <input className={field} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {message && <p role="alert" className="rounded-lg bg-red-950 p-3 text-sm text-red-200">{message}</p>}
        <button type="submit" disabled={login.isPending} className="h-12 rounded-full bg-water font-semibold text-on-water disabled:opacity-60">
          {login.isPending ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  )
}
