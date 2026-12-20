import { useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router'
import { ApiError } from '../api/client'
import {
  invalidateCatalog,
  useImportMvp,
  useProfiles,
  useSetProfilePin,
  useMe,
  useRootActions,
  useRoots,
  useScanStatus,
  useSyncStatus,
  useSystemSettings,
  useUpdateSystem,
} from '../api/queries'
import type { MvpExport, ProfileDto, RootDto } from '../api/types'
import { AddFolder } from '../components/AddFolder'
import { errorText, fieldCls } from '../lib/forms'
import { Dialog } from '../components/Dialog'
import { Icon } from '../components/Icons'
import { Status } from '../components/PageHeader'

const card = 'flex flex-col gap-3 rounded-xl bg-raised p-4'
const h2 = 'text-xl font-extrabold tracking-tight'
const pill = 'inline-flex h-11 items-center gap-2 rounded-full px-5 font-bold disabled:opacity-60'

function RootRow({ root, scanning, onScan, onRemove }: { root: RootDto; scanning: boolean; onScan: () => void; onRemove: () => void }) {
  const online = root.status === 'online'
  return (
    <li className="flex flex-col gap-2 rounded-lg bg-panel p-3">
      <div className="flex items-start gap-3">
        <Icon name="folder" className="mt-1 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{root.label}</p>
          <p className="break-all text-sm text-muted">{root.path}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm">
            <span className="inline-flex items-center gap-1.5 font-semibold" data-status={root.status}>
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${online ? 'bg-[var(--acc)]' : 'bg-red-400'}`} />
              {online ? 'Online' : 'Offline'}
            </span>
            <span className="text-muted">{root.trackCount} {root.trackCount === 1 ? 'faixa' : 'faixas'}</span>
          </p>
          {!online && <p className="mt-1 text-sm text-muted">Pasta inacessível (HD desconectado?). As músicas ficam escondidas, não apagadas.</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!online || scanning} onClick={onScan} className={`${pill} bg-water text-on-water`}>
          <Icon name="lib" />
          {scanning ? 'Lendo…' : 'Ler agora'}
        </button>
        <button type="button" aria-label={`Remover a pasta ${root.label}`} onClick={onRemove} className={`${pill} bg-raised`}>
          <Icon name="trash" />
          Remover
        </button>
      </div>
    </li>
  )
}

function Roots() {
  const roots = useRoots()
  const scan = useScanStatus()
  const { add, remove, scan: scanRoot } = useRootActions()
  const [removing, setRemoving] = useState<RootDto | null>(null)
  const running = scan.data?.state === 'running'
  const wasRunning = useRef(false)

  // Enquanto lê, atualiza a lista (contagem de faixas); no fim, recarrega o catálogo.
  useEffect(() => {
    if (running) wasRunning.current = true
    else if (wasRunning.current) {
      wasRunning.current = false
      invalidateCatalog()
    }
  }, [running])
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => void roots.refetch(), 2000)
    return () => clearInterval(t)
  }, [running, roots])

  const st = scan.data
  return (
    <section aria-labelledby="roots-h" className={card}>
      <h2 id="roots-h" className={h2}>Pastas de música</h2>
      <Status query={roots}>
        {roots.data?.length === 0 && <p className="text-muted">Nenhuma pasta ainda. Adicione a pasta onde estão suas músicas.</p>}
        <ul className="flex flex-col gap-2">
          {roots.data?.map((r) => (
            <RootRow key={r.id} root={r} scanning={running || scanRoot.isPending} onScan={() => scanRoot.mutate(r.id)} onRemove={() => setRemoving(r)} />
          ))}
        </ul>
      </Status>
      {running && st && (
        <p role="status" className="text-sm text-muted">Lendo… {st.filesSeen} arquivos vistos, {st.filesProcessed} novos ou alterados.</p>
      )}
      {!running && st?.state === 'failed' && <p role="alert" className="text-sm text-red-400">A leitura falhou{st.lastError ? `: ${st.lastError}` : '.'}</p>}
      {!running && st?.state === 'idle' && st.finishedAt && (
        <p role="status" className="text-sm text-muted">Última leitura: {st.filesProcessed} novas ou alteradas, {st.filesRemoved} removidas, {st.errors} {st.errors === 1 ? 'erro' : 'erros'}.</p>
      )}
      {scanRoot.isError && <p role="alert" className="text-sm text-red-400">{errorText(scanRoot.error, 'Não foi possível iniciar a leitura.')}</p>}
      <AddFolder busy={add.isPending} onPath={(path) => add.mutate({ path })} />
      {add.isError && <p role="alert" className="text-sm text-red-400">{errorText(add.error, 'Não foi possível adicionar a pasta.')}</p>}
      {removing && (
        <Dialog title={`Remover “${removing.label}”?`} onClose={() => { setRemoving(null); remove.reset() }}>
          <p className="mb-3 text-sm text-muted">As músicas dessa pasta saem da biblioteca. Seus arquivos não são apagados e favoritos e playlists continuam guardados.</p>
          <button type="button" disabled={remove.isPending} className="h-11 w-full rounded-full bg-red-700 font-semibold text-white disabled:opacity-60" onClick={() => remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })}>Remover pasta</button>
          {remove.isError && <p role="alert" className="mt-2 text-sm text-red-400">{remove.error instanceof ApiError && remove.error.status === 409 ? 'Essa pasta está sendo lida agora. Tente depois.' : errorText(remove.error, 'Não foi possível remover.')}</p>}
        </Dialog>
      )}
    </section>
  )
}

function System() {
  const sys = useSystemSettings()
  const update = useUpdateSystem()
  const [port, setPort] = useState('')
  const [savedPort, setSavedPort] = useState<number | null>(null)
  const s = sys.data
  const shown = port === '' ? String(savedPort ?? s?.port ?? '') : port
  const portNum = Number(shown)
  const portValid = Number.isInteger(portNum) && portNum >= 1024 && portNum <= 65535

  return (
    <section aria-labelledby="sys-h" className={card}>
      <h2 id="sys-h" className={h2}>Sistema</h2>
      <Status query={sys}>
        {s && (
          <>
            <div className="flex min-h-11 items-center justify-between gap-3">
              <span id="autostart-l" className="font-semibold">Abrir com o Windows</span>
              <button
                type="button"
                role="switch"
                aria-checked={s.autostart}
                aria-labelledby="autostart-l"
                disabled={update.isPending}
                onClick={() => update.mutate({ autostart: !s.autostart })}
                className={`relative h-8 w-14 shrink-0 rounded-full transition-colors before:absolute before:-inset-2 before:content-[''] ${s.autostart ? 'bg-water' : 'bg-hover'}`}
              >
                <span aria-hidden="true" className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${s.autostart ? 'translate-x-7' : 'translate-x-1'}`} />
              </button>
            </div>
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (portValid) update.mutate({ port: portNum }, { onSuccess: () => { setSavedPort(portNum); setPort('') } })
              }}
            >
              <label className="flex flex-col gap-1 text-sm text-muted">
                Porta
                <div className="flex gap-2">
                  <input className={fieldCls} inputMode="numeric" value={shown} onChange={(e) => setPort(e.target.value)} aria-invalid={!portValid} />
                  <button type="submit" disabled={!portValid || portNum === (savedPort ?? s.port) || update.isPending} className="h-12 shrink-0 rounded-full bg-water px-5 font-bold text-on-water disabled:opacity-60">Salvar</button>
                </div>
              </label>
              {!portValid && <p role="alert" className="text-sm text-red-400">Use um número entre 1024 e 65535.</p>}
            </form>
            {s.restartRequired && <p role="status" className="rounded-lg bg-panel p-3 text-sm">{savedPort ? `A porta ${savedPort} vale` : 'A nova porta vale'} depois de fechar e abrir o Watersong de novo (agora ele usa a {s.port}).</p>}
            {update.isError && <p role="alert" className="text-sm text-red-400">{errorText(update.error, 'Não foi possível salvar.')}</p>}
            <p className="text-sm text-muted">Versão {s.version}</p>
            <p className="break-all text-sm text-muted">Dados em {s.dataDir}</p>
          </>
        )}
      </Status>
    </section>
  )
}

function ImportMvp() {
  const imp = useImportMvp()
  const [parseError, setParseError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  async function onFile(file: File | undefined) {
    setParseError(null)
    if (!file) return
    try {
      const data = JSON.parse(await file.text()) as MvpExport
      if (data.format !== 'watersong-mvp-export' || data.version !== 1) throw new Error('formato')
      imp.mutate(data)
    } catch {
      setParseError('Esse arquivo não é uma exportação do Watersong (mvp-export.json).')
    } finally {
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const done = imp.data
  return (
    <section aria-labelledby="imp-h" className={card}>
      <h2 id="imp-h" className={h2}>Importar dados do MVP</h2>
      <p className="text-sm text-muted">Traga uma vez seus favoritos, playlists e histórico da versão antiga, a partir do arquivo gerado por <code>scripts\export-mvp.ps1</code>.</p>
      <input ref={inputRef} type="file" accept=".json,application/json" aria-label="Arquivo de exportação do MVP" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
      <button type="button" disabled={imp.isPending || !!done} onClick={() => inputRef.current?.click()} className={`${pill} self-start bg-raised border border-line`}>
        {imp.isPending ? 'Importando…' : 'Escolher arquivo e importar'}
      </button>
      {parseError && <p role="alert" className="text-sm text-red-400">{parseError}</p>}
      {imp.isError && (
        <p role="alert" className="text-sm text-red-400">
          {imp.error instanceof ApiError && imp.error.status === 409 ? 'Os dados do MVP já foram importados.' : errorText(imp.error, 'Não foi possível importar.')}
        </p>
      )}
      {done && (
        <p role="status" className="text-sm">
          Importado: {done.imported.favorites} favoritos, {done.imported.playlists} playlists ({done.imported.playlistItems} faixas), {done.imported.plays} reproduções.
          {done.skippedUsers.length > 0 && ` Perfis sem correspondência: ${done.skippedUsers.join(', ')}.`}
        </p>
      )}
    </section>
  )
}

function Sync() {
  const sync = useSyncStatus()
  const disabled = !sync.data || sync.data.state === 'disabled'
  return (
    <section aria-labelledby="sync-h" className={card}>
      <h2 id="sync-h" className={h2}>Sincronização</h2>
      <p className="text-sm text-muted">
        {disabled ? 'Desativada nesta versão. Em breve você poderá manter favoritos, playlists e histórico iguais em todos os seus aparelhos.' : `Estado: ${sync.data?.state}`}
      </p>
      <button type="button" disabled aria-disabled="true" className={`${pill} self-start bg-hover text-muted`}>Conectar ao hub</button>
    </section>
  )
}

function Profiles() {
  const profiles = useProfiles()
  const [editing, setEditing] = useState<ProfileDto | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const setPin = useSetProfilePin()

  return (
    <section aria-labelledby="prof-h" className={card}>
      <h2 id="prof-h" className={h2}>Perfis</h2>
      <p className="text-sm text-muted">O PIN de 4 dígitos é pedido só quando alguém abre o Watersong pelo celular.</p>
      <Status query={profiles}>
        <ul className="flex flex-col gap-2">
          {profiles.data?.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-panel p-3">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-water font-extrabold text-on-water">{p.displayName[0]?.toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{p.displayName}</p>
                <p className="text-sm text-muted">{p.hasPin ? 'Com PIN' : 'Sem PIN'}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-label={`${p.hasPin ? 'Trocar PIN' : 'Definir PIN'} de ${p.displayName}`} className={`${pill} bg-raised`} onClick={() => { setDone(null); setPin.reset(); setEditing(p) }}>
                  {p.hasPin ? 'Trocar PIN' : 'Definir PIN'}
                </button>
                {p.hasPin && (
                  <button type="button" aria-label={`Tirar PIN de ${p.displayName}`} disabled={setPin.isPending} className={`${pill} bg-raised`} onClick={() => setPin.mutate({ id: p.id, pin: null }, { onSuccess: () => setDone(`PIN de ${p.displayName} removido.`) })}>
                    Tirar PIN
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Status>
      {done && <p role="status" className="text-sm">{done}</p>}
      {!editing && setPin.isError && <p role="alert" className="text-sm text-red-400">{errorText(setPin.error, 'Não foi possível salvar o PIN.')}</p>}
      {editing && <PinDialog profile={editing} onClose={() => setEditing(null)} onSaved={() => setDone(`PIN de ${editing.displayName} salvo.`)} />}
    </section>
  )
}

function PinDialog({ profile, onClose, onSaved }: { profile: ProfileDto; onClose: () => void; onSaved: () => void }) {
  const setPin = useSetProfilePin()
  const [pin, setValue] = useState('')
  const [touched, setTouched] = useState(false)
  const valid = /^\d{4}$/.test(pin)

  return (
    <Dialog title={`${profile.hasPin ? 'Trocar' : 'Definir'} PIN de ${profile.displayName}`} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setTouched(true)
          if (valid) setPin.mutate({ id: profile.id, pin }, { onSuccess: () => { onSaved(); onClose() } })
        }}
      >
        <label className="flex flex-col gap-1 text-sm text-muted">
          Novo PIN (4 dígitos)
          <input className={fieldCls} style={{ fontSize: 16 }} type="password" inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="off" autoFocus value={pin} onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 4))} aria-invalid={touched && !valid} />
        </label>
        {touched && !valid && <p role="alert" className="text-sm text-red-400">O PIN tem exatamente 4 dígitos.</p>}
        {setPin.isError && <p role="alert" className="text-sm text-red-400">{errorText(setPin.error, 'Não foi possível salvar o PIN.')}</p>}
        <button type="submit" disabled={setPin.isPending} className={`${pill} justify-center bg-water text-on-water`}>{setPin.isPending ? 'Salvando…' : 'Salvar PIN'}</button>
      </form>
    </Dialog>
  )
}

export default function Settings() {
  const { data: me } = useMe()
  // Acesso de fora (celular): sem Configurações.
  if (me && !me.localAccess) return <Navigate to="/" replace />
  return (
    <div className="flex flex-col gap-4 px-4 pb-8 desk:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight">Configurações</h1>
      <Roots />
      <Profiles />
      <System />
      <ImportMvp />
      <Sync />
    </div>
  )
}
