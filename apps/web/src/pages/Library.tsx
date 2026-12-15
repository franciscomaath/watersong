import { useState } from 'react'
import { Link } from 'react-router'
import { useAlbums, useArtists, usePlaylistActions, usePlaylists } from '../api/queries'
import { AlbumCard, ArtistCard, grid, PlaylistCard } from '../components/Cards'
import { HeartIcon } from '../components/Icons'
import { Status } from '../components/PageHeader'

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
      <Link to="/favorites" className="mb-4 flex min-h-14 items-center gap-3 rounded-lg bg-raised px-3 font-medium"><HeartIcon className="text-accent" />Favoritos</Link>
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
    <div className="flex flex-col gap-4 p-4 desk:p-6">
      <h1 className="text-2xl font-bold">Biblioteca</h1>
      <div className="flex gap-2" role="group" aria-label="Filtrar biblioteca">
        {CHIPS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={chip === k} onClick={() => setChip(k)} className={`h-11 rounded-full px-4 font-medium ${chip === k ? 'bg-water text-on-water' : 'bg-raised'}`}>{label}</button>
        ))}
      </div>
      {chip === 'playlists' && <Playlists />}
      {chip === 'albums' && <Albums />}
      {chip === 'artists' && <Artists />}
    </div>
  )
}
