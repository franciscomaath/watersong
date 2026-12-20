import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { invalidateCatalog, setupKey, useCompleteSetup, useScanStatus } from '../api/queries'
import { queryClient } from '../api/queryClient'
import type { SetupRequest } from '../api/types'
import { AddFolder } from '../components/AddFolder'
import { Icon, Logo } from '../components/Icons'
import { errorText, fieldCls } from '../lib/forms'
import { useWizard } from '../lib/wizard'

type Profile = { username: string; displayName: string; pin: string }
const USERNAME = /^[a-z0-9._-]{3,32}$/
const emptyProfile = (): Profile => ({ username: '', displayName: '', pin: '' })
const btn = 'inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 font-bold disabled:opacity-60'

function profileErrors(p: Profile): Record<string, string> {
  const e: Record<string, string> = {}
  if (!p.displayName.trim()) e.displayName = 'Informe o nome.'
  if (!USERNAME.test(p.username)) e.username = 'Use de 3 a 32 letras minúsculas, números, ponto, hífen ou _.'
  if (p.pin !== '' && !/^\d{4}$/.test(p.pin)) e.pin = 'O PIN tem exatamente 4 dígitos.'
  return e
}

function Steps({ step }: { step: number }) {
  const labels = ['Pastas', 'Perfis', 'Leitura']
  return (
    <ol className="flex justify-center gap-2 text-sm" aria-label="Etapas">
      {labels.map((l, i) => (
        <li key={l} aria-current={i === step ? 'step' : undefined} className={`rounded-full px-3 py-1 font-semibold ${i === step ? 'bg-water text-on-water' : 'bg-raised text-muted'}`}>
          {i + 1}. {l}
        </li>
      ))}
    </ol>
  )
}

export default function Setup() {
  const [step, setStep] = useState(0)
  const [roots, setRoots] = useState<string[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([emptyProfile()])
  const [touched, setTouched] = useState(false)
  const complete = useCompleteSetup()

  useEffect(() => {
    useWizard.setState({ active: true })
  }, [])

  function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (profiles.some((p) => Object.keys(profileErrors(p)).length > 0)) return
    if (new Set(profiles.map((p) => p.username)).size !== profiles.length) return
    const body: SetupRequest = {
      roots: roots.map((path) => ({ path, label: null })),
      profiles: profiles.map((p) => ({ username: p.username, displayName: p.displayName.trim(), pin: p.pin === '' ? null : p.pin })),
    }
    complete.mutate(body, { onSuccess: () => setStep(2) })
  }

  const serverErrors = complete.error instanceof ApiError ? complete.error.problem?.errors : undefined

  return (
    <main className="mx-auto flex min-h-full w-full max-w-lg flex-col gap-5 p-6">
      <div className="flex flex-col items-center gap-3 pt-4">
        <Logo size={64} />
        <h1 className="text-3xl font-extrabold tracking-tight">Bem-vindo ao Watersong</h1>
      </div>
      <Steps step={step} />

      {step === 0 && (
        <section aria-labelledby="s0" className="flex flex-col gap-4">
          <h2 id="s0" className="text-xl font-extrabold">Onde estão suas músicas?</h2>
          <p className="text-muted">Escolha uma ou mais pastas. Você pode mudar isso depois, em Configurações.</p>
          <ul className="flex flex-col gap-2">
            {roots.map((r) => (
              <li key={r} className="flex items-center gap-2 rounded-lg bg-raised p-2 pl-3">
                <Icon name="folder" className="shrink-0" />
                <span className="min-w-0 flex-1 break-all text-sm">{r}</span>
                <button type="button" aria-label={`Remover ${r}`} className="ib" onClick={() => setRoots(roots.filter((x) => x !== r))}><Icon name="x" /></button>
              </li>
            ))}
          </ul>
          <AddFolder label={roots.length ? 'Adicionar outra pasta' : 'Escolher pasta'} onPath={(p) => setRoots((cur) => (cur.some((x) => x.toLowerCase() === p.toLowerCase()) ? cur : [...cur, p]))} />
          <button type="button" disabled={roots.length === 0} onClick={() => setStep(1)} className={`${btn} bg-water text-on-water`}>Continuar</button>
        </section>
      )}

      {step === 1 && (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-labelledby="s1">
          <h2 id="s1" className="text-xl font-extrabold">Quem vai ouvir?</h2>
          <p className="text-muted">Crie 1 ou 2 perfis. Favoritos e playlists são separados por perfil. O PIN é opcional e protege a entrada pelo celular.</p>
          {profiles.map((p, i) => {
            const errs = touched ? profileErrors(p) : {}
            const set = (patch: Partial<Profile>) => setProfiles(profiles.map((x, j) => (j === i ? { ...x, ...patch } : x)))
            const srv = (f: string) => serverErrors?.[`profiles[${i}].${f}`]
            return (
              <fieldset key={i} className="flex flex-col gap-3 rounded-xl bg-raised p-4">
                <legend className="px-1 font-bold">Perfil {i + 1}</legend>
                <label className="flex flex-col gap-1 text-sm text-muted">Nome
                  <input className={fieldCls} value={p.displayName} onChange={(e) => set({ displayName: e.target.value })} aria-invalid={!!errs.displayName} />
                  {errs.displayName && <span role="alert" className="text-red-400">{errs.displayName}</span>}
                </label>
                <label className="flex flex-col gap-1 text-sm text-muted">Usuário
                  <input className={fieldCls} autoCapitalize="none" autoComplete="off" value={p.username} onChange={(e) => set({ username: e.target.value })} aria-invalid={!!errs.username} />
                  {(errs.username ?? srv('username')) && <span role="alert" className="text-red-400">{errs.username ?? srv('username')}</span>}
                </label>
                <label className="flex flex-col gap-1 text-sm text-muted">PIN (opcional)
                  <input className={fieldCls} style={{ fontSize: 16 }} type="password" inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="off" value={p.pin} onChange={(e) => set({ pin: e.target.value.replace(/\D/g, '').slice(0, 4) })} aria-invalid={!!(errs.pin ?? srv('pin'))} aria-describedby={`pin-h-${i}`} />
                  <span id={`pin-h-${i}`}>Pedido só quando você abrir pelo celular. Deixe vazio para entrar sem PIN.</span>
                  {(errs.pin ?? srv('pin')) && <span role="alert" className="text-red-400">{errs.pin ?? srv('pin')}</span>}
                </label>
                {i === 1 && <button type="button" className="min-h-11 self-start text-sm font-semibold text-accent underline" onClick={() => setProfiles([profiles[0]!])}>Remover este perfil</button>}
              </fieldset>
            )
          })}
          {touched && new Set(profiles.map((p) => p.username)).size !== profiles.length && <p role="alert" className="text-sm text-red-400">Os usuários precisam ser diferentes.</p>}
          {profiles.length < 2 && <button type="button" className={`${btn} bg-raised`} onClick={() => setProfiles([...profiles, emptyProfile()])}><Icon name="plus" />Adicionar segundo perfil</button>}
          {complete.isError && (
            <div role="alert" className="rounded-lg bg-red-950 p-3 text-sm text-red-200">
              {complete.error instanceof ApiError && complete.error.status === 409 ? 'A configuração inicial já foi feita.' : errorText(complete.error, 'Não foi possível concluir.')}
              {serverErrors && <ul className="mt-1 list-disc pl-5">{Object.entries(serverErrors).map(([k, v]) => <li key={k}>{v}</li>)}</ul>}
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" className={`${btn} bg-raised`} onClick={() => setStep(0)}>Voltar</button>
            <button type="submit" disabled={complete.isPending} className={`${btn} flex-1 bg-water text-on-water`}>{complete.isPending ? 'Criando…' : 'Concluir e ler as músicas'}</button>
          </div>
        </form>
      )}

      {step === 2 && <ScanStep />}
    </main>
  )
}

function ScanStep() {
  const scan = useScanStatus()
  const st = scan.data
  const running = !st || st.state === 'running'
  const failed = st?.state === 'failed'

  function finish() {
    invalidateCatalog()
    useWizard.setState({ active: false })
    void queryClient.invalidateQueries({ queryKey: setupKey })
  }

  return (
    <section aria-labelledby="s2" className="flex flex-col gap-4">
      <h2 id="s2" className="text-xl font-extrabold">{running ? 'Lendo suas músicas…' : failed ? 'A leitura falhou' : 'Tudo pronto!'}</h2>
      {st && (
        <div role="status" className="flex flex-col gap-2 rounded-xl bg-raised p-4">
          <div className="h-2 overflow-hidden rounded-full bg-hover" aria-hidden="true">
            <div className={`h-full rounded-full bg-water ${running ? 'animate-pulse motion-reduce:animate-none' : ''}`} style={{ width: running ? '60%' : '100%' }} />
          </div>
          <p>{st.filesSeen} arquivos vistos, {st.filesProcessed} músicas {st.filesProcessed === 1 ? 'adicionada' : 'adicionadas'}.</p>
          {st.errors > 0 && <p className="text-sm text-muted">{st.errors} {st.errors === 1 ? 'arquivo com problema' : 'arquivos com problema'}.</p>}
          {failed && <p role="alert" className="text-sm text-red-400">{st.lastError ?? 'Erro ao ler a biblioteca.'}</p>}
        </div>
      )}
      <button type="button" onClick={finish} disabled={running} className={`${btn} bg-water text-on-water`}>{running ? 'Lendo…' : 'Começar a ouvir'}</button>
    </section>
  )
}
