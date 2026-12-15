import { useState } from 'react'
import { useDebounced, useSearch } from '../api/queries'
import { AlbumCard, ArtistCard, grid } from '../components/Cards'
import { SearchIcon } from '../components/Icons'
import { TrackRow } from '../components/TrackRow'
import { usePlayer } from '../player/store'

export default function Search() {
  const [q, setQ] = useState('')
  const term = useDebounced(q, 250)
  const search = useSearch(term)
  const playQueue = usePlayer((s) => s.playQueue)
  const r = search.data
  const empty = r && !r.artists.length && !r.albums.length && !r.tracks.length

  return (
    <div className="flex flex-col gap-6 p-4 desk:p-6">
      <h1 className="text-2xl font-bold">Buscar</h1>
      <label className="relative block">
        <span className="sr-only">Buscar músicas, álbuns e artistas</span>
        <SearchIcon className="pointer-events-none absolute left-3 top-3 text-muted" />
        <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Músicas, álbuns, artistas" className="h-12 w-full rounded-full bg-raised pl-12 pr-4" />
      </label>
      {search.isFetching && <p className="text-sm text-muted" role="status">Buscando…</p>}
      {search.isError && <p role="alert" className="text-red-400">Falha na busca.</p>}
      {empty && term.trim() && <p className="text-muted">Nada encontrado para “{term.trim()}”.</p>}
      {r && r.tracks.length > 0 && (
        <section aria-labelledby="s-t"><h2 id="s-t" className="mb-2 text-lg font-semibold">Músicas</h2>
          {r.tracks.map((t, i) => <TrackRow key={t.id} track={t} onPlay={() => playQueue(r.tracks, i, 'search')} />)}
        </section>
      )}
      {r && r.albums.length > 0 && (
        <section aria-labelledby="s-a"><h2 id="s-a" className="mb-2 text-lg font-semibold">Álbuns</h2>
          <div className={grid}>{r.albums.map((a) => <AlbumCard key={a.id} album={a} />)}</div>
        </section>
      )}
      {r && r.artists.length > 0 && (
        <section aria-labelledby="s-r"><h2 id="s-r" className="mb-2 text-lg font-semibold">Artistas</h2>
          <div className={grid}>{r.artists.map((a) => <ArtistCard key={a.id} artist={a} />)}</div>
        </section>
      )}
    </div>
  )
}
