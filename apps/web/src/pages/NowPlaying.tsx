import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import { qualityLabel } from '../lib/format'
import { useCoverPalette } from '../lib/palette'
import { useUi } from '../lib/ui'
import { currentTrack, usePlayer } from '../player/store'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icons'
import { ProgressBar, Range, TransportControls } from '../components/PlayerControls'
import { TLink } from '../components/TLink'
import { useGo } from '../components/useGo'
import { AddToPlaylistButton, FavButton } from '../components/TrackRow'

const BARS = Array.from({ length: 32 }, (_, k) => k)

/** Agora tocando em tela cheia. Fundo vivo nas cores da capa; o visualizador é só decoração (não usa o áudio). */
export default function NowPlaying() {
  const track = usePlayer(currentTrack)
  const playing = usePlayer((s) => s.playing)
  const queue = usePlayer((s) => s.queue)
  const order = usePlayer((s) => s.order)
  const orderPos = usePlayer((s) => s.orderPos)
  const jumpTo = usePlayer((s) => s.jumpTo)
  const volume = usePlayer((s) => s.volume)
  const setVolume = usePlayer((s) => s.setVolume)
  const setQueueOpen = useUi((s) => s.setQueueOpen)
  const [c1, c2, c3] = useCoverPalette(track?.coverUrl ?? null)
  const go = useGo()
  const navigate = useNavigate()
  const close = () => (history.length > 1 ? go(-1, document.querySelector('[data-hero]')) : void navigate('/'))
  const upcoming = order.slice(orderPos + 1, orderPos + 7).map((i) => queue[i]).filter(Boolean)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  return createPortal(
    <div className={`np np-enter fixed inset-0 z-[60] overflow-y-auto bg-[#07080a] text-white ${playing ? 'is-playing' : ''}`} style={{ '--c1': c1, '--c2': c2, '--c3': c3 } as React.CSSProperties}>
      <div className="aurora pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true"><i /><i /><i /></div>
      <div className="relative mx-auto flex min-h-full w-full max-w-5xl flex-col gap-5 p-4 pb-8 desk:p-8">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Fechar Agora tocando" className="ib" onClick={close}><Icon name="chev" /></button>
          <span className="text-xs font-bold uppercase tracking-wider text-white/80">Tocando agora</span>
          <button type="button" aria-label="Fila" className="ib" onClick={() => setQueueOpen(true)}><Icon name="queue" /></button>
        </div>
        {!track ? (
          <p className="m-auto text-white/80">Nada tocando. Escolha uma faixa para começar.</p>
        ) : (
          <div className="grid flex-1 items-center gap-6 desk:grid-cols-2 desk:gap-12">
            <Cover hero coverUrl={track.coverUrl} size={600} className="mx-auto w-full max-w-[min(100%,420px)] rounded-2xl shadow-[0_30px_80px_rgba(0,0,0,0.55)] desk:max-w-[480px]" />
            <div className="flex min-w-0 flex-col gap-5">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <h1 className="line-clamp-2 break-words text-3xl font-extrabold tracking-tight desk:text-5xl">{track.title}</h1>
                  <TLink to={`/artist/${track.artist.id}`} className="block truncate text-lg text-white/80 hover:underline">{track.artist.name}</TLink>
                </div>
                <FavButton track={track} />
                <AddToPlaylistButton track={track} />
              </div>
              <div className="viz hidden h-14 desk:flex" aria-hidden="true">{BARS.map((k) => <i key={k} style={{ '--k': k } as React.CSSProperties} />)}</div>
              <div>
                <ProgressBar className="!text-white/80" />
                <span className="ml-12 mt-1 inline-block rounded-full border border-white/40 px-3 py-0.5 text-xs font-bold tracking-wide">{qualityLabel(track)}</span>
              </div>
              <TransportControls big />
              <div className="flex items-center gap-2 text-white/80"><Icon name="vol" /><Range label="Volume" className="max-w-[200px]" value={volume} max={1} step={0.01} onChange={setVolume} /></div>
              {upcoming.length > 0 && (
                <section aria-labelledby="np-next">
                  <h2 id="np-next" className="mb-1 text-xs font-bold uppercase tracking-wider text-white/70">A seguir</h2>
                  {upcoming.map((t, k) => (
                    <button key={`${t!.id}-${k}`} type="button" onClick={() => jumpTo(orderPos + 1 + k)} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-white/10">
                      <Cover coverUrl={t!.coverUrl} size={96} className="h-10 w-10 rounded-md" />
                      <span className="min-w-0"><span className="block truncate font-semibold">{t!.title}</span><span className="block truncate text-sm text-white/70">{t!.artist.name}</span></span>
                    </button>
                  ))}
                </section>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
