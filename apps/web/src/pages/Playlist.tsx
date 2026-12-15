import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { usePlaylist, usePlaylistActions } from '../api/queries'
import { PlaylistMosaic } from '../components/Cards'
import { Dialog } from '../components/Dialog'
import { Band, PlayBig } from '../components/Band'
import { Icon } from '../components/Icons'
import { Status } from '../components/PageHeader'
import { TrackRow } from '../components/TrackRow'
import { usePlayer } from '../player/store'

export default function Playlist() {
  const id = Number(useParams().id)
  const q = usePlaylist(id)
  const { rename, remove, removeTrack } = usePlaylistActions()
  const playQueue = usePlayer((s) => s.playQueue)
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null)
  const [name, setName] = useState('')
  const p = q.data
  const tracks = p?.tracks.map((t) => t.track) ?? []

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
                <p className="text-muted">{p.trackCount} faixas</p>
              </div>
            </Band>
            <div className="px-3 pb-6 desk:px-6">
            <div className="mb-3 flex items-center gap-2 px-1">
              <PlayBig label={`Tocar ${p.name}`} disabled={!tracks.length} onClick={() => playQueue(tracks, 0, 'playlist')} />
              <button type="button" aria-label="Renomear playlist" className="ib bg-raised" onClick={() => { setName(p.name); setDialog('rename') }}><Icon name="edit" /></button>
              <button type="button" aria-label="Apagar playlist" className="ib bg-raised" onClick={() => setDialog('delete')}><Icon name="trash" /></button>
            </div>
            {tracks.length === 0 && <p className="text-muted">Playlist vazia. Use o + em qualquer faixa para adicionar.</p>}
            {p.tracks.map(({ position, track }, i) => (
              <TrackRow key={position} track={track} onPlay={() => playQueue(tracks, i, 'playlist')}
                extra={<button type="button" aria-label={`Remover ${track.title} da playlist`} className="ib" onClick={() => removeTrack.mutate({ id, position })}><Icon name="trash" className="!h-5 !w-5" /></button>} />
            ))}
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
