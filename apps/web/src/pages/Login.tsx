import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { useLogin, useProfiles, useSelectProfile } from '../api/queries'
import { Logo } from '../components/Icons'

const field = 'h-12 w-full rounded-lg border border-line bg-raised px-3 text-fg placeholder:text-muted'

/** No próprio PC: "Quem está ouvindo?" sem senha. Fora dele (celular), formulário de senha. */
export default function Login({ local }: { local: boolean }) {
  const profiles = useProfiles(local)
  const select = useSelectProfile()
  const [password, setPassword] = useState(false)
  if (local && !password) {
    if (profiles.isPending) return <p className="p-6 text-muted" role="status">Carregando…</p>
    if (profiles.data && profiles.data.length > 0) {
      return (
        <main className="flex min-h-full items-center justify-center p-6">
          <div className="flex w-full max-w-sm flex-col gap-4">
            <div className="flex flex-col items-center gap-3 pb-2">
              <Logo size={64} />
              <h1 className="text-3xl font-extrabold tracking-tight">Quem está ouvindo?</h1>
            </div>
            <ul className="flex flex-col gap-2">
              {profiles.data.map((p) => (
                <li key={p.id}>
                  <button type="button" disabled={select.isPending} onClick={() => select.mutate(p.id)} className="flex min-h-14 w-full items-center gap-3 rounded-xl bg-raised px-4 text-left text-lg font-bold hover:bg-hover disabled:opacity-60">
                    <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-water font-extrabold text-on-water">{p.displayName[0]?.toUpperCase()}</span>
                    {p.displayName}
                  </button>
                </li>
              ))}
            </ul>
            {select.isError && <p role="alert" className="rounded-lg bg-red-950 p-3 text-sm text-red-200">Não foi possível entrar. Tente de novo.</p>}
            <button type="button" className="min-h-11 text-sm font-semibold text-accent underline" onClick={() => setPassword(true)}>Entrar com usuário e senha</button>
          </div>
        </main>
      )
    }
  }
  return <PasswordLogin />
}

function PasswordLogin() {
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
