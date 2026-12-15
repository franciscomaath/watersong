import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { usePlaylist, usePlaylistActions } from '../api/queries'
import { PlaylistMosaic } from '../components/Cards'
import { Dialog } from '../components/Dialog'
import { EditIcon, PlayIcon, TrashIcon } from '../components/Icons'
import { BackButton, Status } from '../components/PageHeader'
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
    <div className="p-4 desk:p-6">
      <BackButton />
      <Status query={q}>
        {p && (
          <>
            <div className="my-4 flex items-end gap-4">
              <PlaylistMosaic urls={p.coverUrls} className="w-36 shrink-0 rounded-xl desk:w-48" />
              <div className="min-w-0">
                <h1 className="break-words text-3xl font-bold">{p.name}</h1>
                <p className="text-muted">{p.trackCount} faixas</p>
              </div>
            </div>
            <div className="mb-3 flex items-center gap-2">
              <button type="button" aria-label={`Tocar ${p.name}`} disabled={!tracks.length} className="flex h-14 w-14 items-center justify-center rounded-full bg-water text-on-water disabled:opacity-50" onClick={() => playQueue(tracks, 0, 'playlist')}><PlayIcon width={28} height={28} /></button>
              <button type="button" aria-label="Renomear playlist" className="flex h-11 w-11 items-center justify-center rounded-full bg-raised" onClick={() => { setName(p.name); setDialog('rename') }}><EditIcon /></button>
              <button type="button" aria-label="Apagar playlist" className="flex h-11 w-11 items-center justify-center rounded-full bg-raised" onClick={() => setDialog('delete')}><TrashIcon /></button>
            </div>
            {tracks.length === 0 && <p className="text-muted">Playlist vazia. Use o + em qualquer faixa para adicionar.</p>}
            {p.tracks.map(({ position, track }, i) => (
              <TrackRow key={position} track={track} onPlay={() => playQueue(tracks, i, 'playlist')}
                extra={<button type="button" aria-label={`Remover ${track.title} da playlist`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted" onClick={() => removeTrack.mutate({ id, position })}><TrashIcon width={20} height={20} /></button>} />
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
          </>
        )}
      </Status>
    </div>
  )
}
