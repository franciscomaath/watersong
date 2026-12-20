import { useEffect } from 'react'
import { useUi } from '../lib/ui'
import { currentTrack, usePlayer } from '../player/store'
import { Cover } from './Cover'
import { Icon } from './Icons'
import { AutoContinueSwitch } from './AutoContinue'

/** Fila de reprodução como gaveta lateral (desktop) / folha inferior (celular). */
export function QueueDrawer() {
  const open = useUi((s) => s.queueOpen)
  const setOpen = useUi((s) => s.setQueueOpen)
  const queue = usePlayer((s) => s.queue)
  const order = usePlayer((s) => s.order)
  const orderPos = usePlayer((s) => s.orderPos)
  const track = usePlayer(currentTrack)
  const jumpTo = usePlayer((s) => s.jumpTo)
  const fromRadio = usePlayer((s) => s.fromRadio)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [open, setOpen])

  const all = order.slice(orderPos + 1).map((i, k) => ({ i, k, t: queue[i] })).filter((x) => x.t)
  const upcoming = all.filter((x) => !fromRadio[x.i])
  const suggestions = all.filter((x) => fromRadio[x.i])

  return (
    <aside
      aria-label="Fila de reprodução"
      aria-hidden={!open}
      inert={!open}
      className={`fixed z-[70] flex flex-col rounded-[14px] bg-raised shadow-2xl transition-transform duration-500 [transition-timing-function:var(--ease)] max-desk:inset-x-2 max-desk:bottom-2 max-desk:max-h-[70dvh] desk:bottom-24 desk:right-2 desk:top-2 desk:w-[360px] ${open ? 'translate-x-0 translate-y-0' : 'max-desk:translate-y-[110%] desk:translate-x-[110%]'}`}
    >
      <div className="flex items-center justify-between px-4 pt-3">
        <h2 className="text-lg font-extrabold">Fila</h2>
        <button type="button" aria-label="Fechar fila" className="ib" onClick={() => setOpen(false)}><Icon name="x" /></button>
      </div>
      <div className="px-2 pt-1"><AutoContinueSwitch  /></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {track ? (
          <>
            <h3 className="px-2 pb-1 pt-2 text-xs font-bold uppercase tracking-wider text-muted">Tocando agora</h3>
            <Item t={track} on />
            <h3 className="px-2 pb-1 pt-3 text-xs font-bold uppercase tracking-wider text-muted">A seguir</h3>
            {upcoming.length === 0 && <p className="px-2 text-sm text-muted">Nenhuma faixa a seguir.</p>}
            {upcoming.map(({ i, k, t }) => <Item key={`${i}-${k}`} t={t!} onClick={() => jumpTo(orderPos + 1 + k)} />)}
            {suggestions.length > 0 && (
              <>
                <h3 className="px-2 pb-1 pt-3 text-xs font-bold uppercase tracking-wider text-muted">Sugestões</h3>
                {suggestions.map(({ i, k, t }) => <Item key={`${i}-${k}`} t={t!} onClick={() => jumpTo(orderPos + 1 + k)} />)}
              </>
            )}
          </>
        ) : (
          <p className="p-4 text-muted">A fila está vazia.</p>
        )}
      </div>
    </aside>
  )
}

function Item({ t, on, onClick }: { t: import('../api/types').TrackDto; on?: boolean; onClick?: () => void }) {
  return (
    <button type="button" disabled={!onClick} onClick={onClick} className={`row-q flex min-h-14 w-full items-center gap-3 rounded-lg px-2 text-left ${onClick ? 'hover:bg-hover' : ''} ${on ? 'tr-on' : ''}`}>
      <Cover coverUrl={t.coverUrl} size={96} className="h-11 w-11 rounded-md" />
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-semibold ${on ? 'text-accent' : ''}`}>{t.title}</span>
        <span className="block truncate text-sm text-muted">{t.artist.name}</span>
      </span>
      {on && <span className="eq"><i /><i /><i /></span>}
    </button>
  )
}
