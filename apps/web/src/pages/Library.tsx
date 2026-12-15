import { useState } from 'react'
import { useAlbums, useArtists, usePlaylistActions, usePlaylists } from '../api/queries'
import { AlbumCard, ArtistCard, grid, PlaylistCard } from '../components/Cards'
import { Icon } from '../components/Icons'
import { TLink } from '../components/TLink'
import { Status } from '../components/PageHeader'
import { ScanPanel } from '../components/ScanPanel'

type Chip = 'playlists' | 'albums' | 'artists'
const CHIPS: [Chip, string][] = [['playlists', 'Playlists'], ['albums', 'Álbuns'], ['artists', 'Artistas']]

function Playlists() {
  const playlists = usePlaylists()
  const { create } = usePlaylistActions()
  const [name, setName] = useState('')
  return (
    <>
      <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n) create.mutate(n, { onSuccess: () => setName('') }) }}>
        <input aria-label="Nome da nova playlist" placeholder="Nova playlist" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3" />
        <button type="submit" disabled={create.isPending} className="h-11 rounded-full bg-water px-4 font-semibold text-on-water">Criar</button>
      </form>
      {create.isError && <p role="alert" className="mb-2 text-red-400">Não foi possível criar (nome vazio ou longo demais).</p>}
      <TLink to="/favorites" className="mb-4 flex min-h-14 items-center gap-3 rounded-lg bg-raised px-3 font-bold hover:bg-hover"><Icon name="heart" className="text-[var(--heart)]" />Favoritos</TLink>
      <Status query={playlists}>
        {playlists.data?.length === 0 ? <p className="text-muted">Nenhuma playlist ainda.</p> : <div className={grid}>{playlists.data?.map((p) => <PlaylistCard key={p.id} playlist={p} />)}</div>}
      </Status>
    </>
  )
}
function Albums() {
  const q = useAlbums('title', 200)
  return <Status query={q}><div className={grid}>{q.data?.items.map((a) => <AlbumCard key={a.id} album={a} />)}</div></Status>
}
function Artists() {
  const q = useArtists()
  return <Status query={q}><div className={grid}>{q.data?.items.map((a) => <ArtistCard key={a.id} artist={a} />)}</div></Status>
}

export default function Library() {
  const [chip, setChip] = useState<Chip>('playlists')
  return (
    <div className="flex flex-col gap-4 px-4 pb-8 desk:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight">Sua biblioteca</h1>
      <ScanPanel />
      <div className="flex gap-2" role="group" aria-label="Filtrar biblioteca">
        {CHIPS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={chip === k} onClick={() => setChip(k)} className={`h-11 rounded-full px-4 font-semibold transition-colors ${chip === k ? 'bg-fg text-ink' : 'bg-raised hover:bg-hover'}`}>{label}</button>
        ))}
      </div>
      {chip === 'playlists' && <Playlists />}
      {chip === 'albums' && <Albums />}
      {chip === 'artists' && <Artists />}
    </div>
  )
}
