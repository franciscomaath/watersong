import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { useProfiles, useSelectProfile } from '../api/queries'
import type { ProfileDto } from '../api/types'
import { Logo } from '../components/Icons'

/** "Quem está ouvindo?": no PC entra direto; no celular (`local` falso) pede o PIN dos perfis que têm um. */
export default function Login({ local }: { local: boolean }) {
  const profiles = useProfiles()
  const select = useSelectProfile()
  const [asking, setAsking] = useState<ProfileDto | null>(null)

  if (asking) return <PinEntry profile={asking} onBack={() => setAsking(null)} />

  return (
    <main className="flex min-h-full items-center justify-center p-6">
      <div className="flex w-full max-w-sm flex-col gap-4">
        <div className="flex flex-col items-center gap-3 pb-2">
          <Logo size={64} />
          <h1 className="text-3xl font-extrabold tracking-tight">Quem está ouvindo?</h1>
        </div>
        {profiles.isPending && <p className="text-center text-muted" role="status">Carregando…</p>}
        {profiles.isError && <p role="alert" className="rounded-lg bg-red-950 p-3 text-sm text-red-200">Não foi possível carregar os perfis.</p>}
        {profiles.data?.length === 0 && <p className="text-center text-muted">Nenhum perfil criado ainda.</p>}
        <ul className="flex flex-col gap-2">
          {profiles.data?.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                disabled={select.isPending}
                onClick={() => (!local && p.hasPin ? setAsking(p) : select.mutate({ userId: p.id }))}
                className="flex min-h-14 w-full items-center gap-3 rounded-xl bg-raised px-4 text-left text-lg font-bold hover:bg-hover disabled:opacity-60"
              >
                <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-water font-extrabold text-on-water">{p.displayName[0]?.toUpperCase()}</span>
                <span className="min-w-0 flex-1 truncate">{p.displayName}</span>
                {!local && p.hasPin && <span className="text-sm font-semibold text-muted">PIN</span>}
              </button>
            </li>
          ))}
        </ul>
        {select.isError && <p role="alert" className="rounded-lg bg-red-950 p-3 text-sm text-red-200">Não foi possível entrar. Tente de novo.</p>}
      </div>
    </main>
  )
}

function waitText(seconds: number | null) {
  const min = Math.max(1, Math.ceil((seconds ?? 300) / 60))
  return `Muitas tentativas. Tente de novo em ${min} min.`
}

function PinEntry({ profile, onBack }: { profile: ProfileDto; onBack: () => void }) {
  const select = useSelectProfile()
  const [pin, setPin] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    input.current?.focus()
  }, [])

  function change(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 4)
    setPin(digits)
    if (digits.length === 4) {
      select.mutate(
        { userId: profile.id, pin: digits },
        {
          onError: () => {
            setPin('')
            // O campo estava desligado durante o envio: devolve o foco depois que ele reabilitar.
            setTimeout(() => input.current?.focus(), 0)
          },
        },
      )
    }
  }

  const err = select.error
  const locked = err instanceof ApiError && err.status === 429
  const message =
    err instanceof ApiError
      ? err.status === 401
        ? 'PIN incorreto'
        : locked
          ? waitText(err.retryAfter)
          : 'Não foi possível entrar. Tente de novo.'
      : err
        ? 'Sem conexão com o servidor.'
        : null

  return (
    <main className="flex min-h-full items-center justify-center p-6">
      <div className="flex w-full max-w-sm flex-col items-center gap-5">
        <Logo size={64} />
        <h1 className="text-center text-2xl font-extrabold tracking-tight">Olá, {profile.displayName}</h1>
        <label className="flex w-full flex-col items-center gap-3 text-sm text-muted">
          Digite seu PIN de 4 dígitos
          <span className="relative flex gap-3">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} aria-hidden="true" className={`flex h-14 w-12 items-center justify-center rounded-xl border-2 bg-raised text-2xl font-extrabold text-fg ${i === pin.length && !locked ? 'border-water' : 'border-line'}`}>
                {i < pin.length ? '•' : ''}
              </span>
            ))}
            <input
              ref={input}
              aria-label="PIN de 4 dígitos"
              aria-invalid={!!message}
              className="absolute inset-0 h-full w-full cursor-pointer bg-transparent text-transparent caret-transparent opacity-0"
              style={{ fontSize: 16 }}
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="one-time-code"
              maxLength={4}
              value={pin}
              disabled={select.isPending || locked}
              onChange={(e) => change(e.target.value)}
            />
          </span>
        </label>
        <p role="alert" className={`min-h-6 text-center text-sm text-red-300 ${message ? '' : 'invisible'}`}>{message ?? ' '}</p>
        <button type="button" className="min-h-11 rounded-full bg-raised px-6 font-semibold" onClick={onBack}>Trocar de perfil</button>
      </div>
    </main>
  )
}
