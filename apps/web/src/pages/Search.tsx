import { useState } from 'react'
import { useDebounced, useSearch } from '../api/queries'
import { AlbumCard, ArtistCard, grid } from '../components/Cards'
import { Icon } from '../components/Icons'
import { TrackRow } from '../components/TrackRow'
import { usePlayer } from '../player/store'

export default function Search() {
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<'all' | 'tracks' | 'albums' | 'artists'>('all')
  const show = (k: string) => kind === 'all' || kind === k
  const term = useDebounced(q, 250)
  const search = useSearch(term)
  const playQueue = usePlayer((s) => s.playQueue)
  const r = search.data
  const empty = r && !r.artists.length && !r.albums.length && !r.tracks.length

  return (
    <div className="flex flex-col gap-6 px-4 pb-8 desk:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight">Buscar</h1>
      <label className="relative block">
        <span className="sr-only">Buscar músicas, álbuns e artistas</span>
        <Icon name="search" className="pointer-events-none absolute left-4 top-3.5 text-muted" />
        <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Músicas, álbuns, artistas" className="h-12 w-full rounded-full bg-raised pl-12 pr-4 outline-none ring-[var(--acc)] focus:ring-2" />
      </label>
      {!term.trim() && <p className="text-muted">Digite para buscar músicas, álbuns e artistas.</p>}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar resultados">
        {([['all', 'Tudo'], ['tracks', 'Músicas'], ['albums', 'Álbuns'], ['artists', 'Artistas']] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`h-11 rounded-full px-4 font-semibold transition-colors ${kind === k ? 'bg-fg text-ink' : 'bg-raised hover:bg-hover'}`}>{l}</button>
        ))}
      </div>
      {search.isFetching && <p className="text-sm text-muted" role="status">Buscando…</p>}
      {search.isError && <p role="alert" className="text-red-400">Falha na busca.</p>}
      {empty && term.trim() && <p className="text-muted">Nada encontrado para “{term.trim()}”.</p>}
      {r && show('tracks') && r.tracks.length > 0 && (
        <section aria-labelledby="s-t"><h2 id="s-t" className="mb-2 text-lg font-extrabold">Músicas</h2>
          {r.tracks.map((t, i) => <TrackRow key={t.id} track={t} onPlay={() => playQueue(r.tracks, i, 'search')} />)}
        </section>
      )}
      {r && show('albums') && r.albums.length > 0 && (
        <section aria-labelledby="s-a"><h2 id="s-a" className="mb-2 text-lg font-extrabold">Álbuns</h2>
          <div className={grid}>{r.albums.map((a) => <AlbumCard key={a.id} album={a} />)}</div>
        </section>
      )}
      {r && show('artists') && r.artists.length > 0 && (
        <section aria-labelledby="s-r"><h2 id="s-r" className="mb-2 text-lg font-extrabold">Artistas</h2>
          <div className={grid}>{r.artists.map((a) => <ArtistCard key={a.id} artist={a} />)}</div>
        </section>
      )}
    </div>
  )
}
