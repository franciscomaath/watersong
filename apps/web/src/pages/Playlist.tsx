import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { usePlaylist, usePlaylistActions } from '../api/queries'
import { PlaylistMosaic } from '../components/Cards'
import { Dialog } from '../components/Dialog'
import { Band, PlayBig } from '../components/Band'
import { Icon } from '../components/Icons'
import { Status } from '../components/PageHeader'
import { TrackRow } from '../components/TrackRow'
import { UnavailableRow } from '../components/Unavailable'
import { playable } from '../lib/unavailable'
import { usePlayer } from '../player/store'

export default function Playlist() {
  const id = useParams().id ?? ''
  const q = usePlaylist(id)
  const { rename, remove, removeItem, moveItem } = usePlaylistActions()
  const playQueue = usePlayer((s) => s.playQueue)
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null)
  const [name, setName] = useState('')
  const p = q.data
  const [reorder, setReorder] = useState(false)
  const items = p?.items ?? []
  const tracks = playable(items)

  return (
    <div>
      <Status query={q}>
        {p && (
          <>
            <Band coverUrl={p.coverUrls[0] ?? null}>
              <PlaylistMosaic urls={p.coverUrls} className="w-40 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.45)] desk:w-52" />
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider">Playlist</p>
                <h1 className="break-words text-3xl font-extrabold tracking-tight desk:text-5xl">{p.name}</h1>
                <p className="text-muted">{p.trackCount} faixas{p.availableCount < p.trackCount ? `, ${p.availableCount} neste aparelho` : ''}</p>
              </div>
            </Band>
            <div className="px-3 pb-6 desk:px-6">
            <div className="mb-3 flex items-center gap-2 px-1">
              <PlayBig label={`Tocar ${p.name}`} disabled={!tracks.length} onClick={() => playQueue(tracks, 0, 'playlist')} />
              <button type="button" aria-label="Renomear playlist" className="ib bg-raised" onClick={() => { setName(p.name); setDialog('rename') }}><Icon name="edit" /></button>
              <button type="button" aria-label="Reordenar faixas" aria-pressed={reorder} className={`ib ${reorder ? 'bg-water text-on-water' : 'bg-raised'}`} onClick={() => setReorder((v) => !v)} disabled={items.length < 2}><Icon name="queue" /></button>
              <button type="button" aria-label="Apagar playlist" className="ib bg-raised" onClick={() => setDialog('delete')}><Icon name="trash" /></button>
            </div>
            {items.length === 0 && <p className="text-muted">Playlist vazia. Use o + em qualquer faixa para adicionar.</p>}
            {items.map((it, i) => {
              const remove_ = <button type="button" aria-label={`Remover ${it.title} da playlist`} className="ib" onClick={() => removeItem.mutate({ id, itemId: it.id })}><Icon name="trash" className="!h-5 !w-5" /></button>
              const move = reorder && (
                <>
                  <button type="button" aria-label={`Subir ${it.title}`} className="ib" disabled={i === 0 || moveItem.isPending} onClick={() => moveItem.mutate({ id, itemId: it.id, afterItemId: items[i - 2]?.id ?? null, beforeItemId: items[i - 1]!.id })}><Icon name="chev" className="rotate-180 !h-5 !w-5" /></button>
                  <button type="button" aria-label={`Descer ${it.title}`} className="ib" disabled={i === items.length - 1 || moveItem.isPending} onClick={() => moveItem.mutate({ id, itemId: it.id, afterItemId: items[i + 1]!.id, beforeItemId: items[i + 2]?.id ?? null })}><Icon name="chev" className="!h-5 !w-5" /></button>
                </>
              )
              const extra = <>{move}{remove_}</>
              if (it.available && it.track) return <TrackRow key={it.id} track={it.track} onPlay={() => playQueue(tracks, tracks.indexOf(it.track!), 'playlist')} extra={extra} />
              return <UnavailableRow key={it.id} item={it} extra={extra} />
            })}
            {moveItem.isError && <p role="alert" className="mt-2 text-sm text-red-400">Não foi possível mover. Tente de novo.</p>}
            {dialog === 'rename' && (
              <Dialog title="Renomear playlist" onClose={() => setDialog(null)}>
                <form onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n) rename.mutate({ id, name: n }, { onSuccess: () => setDialog(null) }) }} className="flex gap-2">
                  <input aria-label="Nome" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3" />
                  <button type="submit" className="h-11 rounded-full bg-water px-4 font-semibold text-on-water">Salvar</button>
                </form>
                {rename.isError && <p role="alert" className="mt-2 text-sm text-red-400">Nome inválido.</p>}
              </Dialog>
            )}
            {dialog === 'delete' && (
              <Dialog title={`Apagar “${p.name}”?`} onClose={() => setDialog(null)}>
                <button type="button" className="h-11 w-full rounded-full bg-red-700 font-semibold text-white" onClick={() => remove.mutate(id, { onSuccess: () => void navigate('/library', { replace: true }) })}>Apagar</button>
              </Dialog>
            )}
            </div>
          </>
        )}
      </Status>
    </div>
  )
}
