import { Link } from 'react-router'
import { useAlbums, usePlaylists, useRecentPlays, useMe } from '../api/queries'
import { AlbumCard, grid, PlaylistCard } from '../components/Cards'
import { Cover } from '../components/Cover'
import { PlayIcon } from '../components/Icons'
import { usePlayer } from '../player/store'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

export default function Home() {
  const { data: me } = useMe()
  const recent = useRecentPlays(20)
  const albums = useAlbums('recent', 12)
  const playlists = usePlaylists()
  const playQueue = usePlayer((s) => s.playQueue)
  const tracks = recent.data?.map((r) => r.track) ?? []
  const hero = tracks[0]

  return (
    <div className="flex flex-col gap-8 p-4 desk:p-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold">{greeting()}{me ? `, ${me.displayName}` : ''}</h1>
        <Link to="/search" className="flex h-12 items-center rounded-full bg-raised px-4 text-muted">Buscar músicas, álbuns, artistas</Link>
      </header>

      {hero && (
        <section aria-labelledby="continue-h">
          <h2 id="continue-h" className="mb-2 text-lg font-semibold">Continuar ouvindo</h2>
          <button type="button" onClick={() => playQueue(tracks, 0, 'queue')} className="flex w-full items-center gap-4 rounded-2xl bg-gradient-to-br from-water/30 to-raised p-3 text-left">
            <Cover coverUrl={hero.coverUrl} size={300} className="h-24 w-24 shrink-0 rounded-xl" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xl font-bold">{hero.title}</span>
              <span className="block truncate text-muted">{hero.artist.name} · {hero.album.title}</span>
            </span>
            <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-water text-on-water"><PlayIcon /></span>
          </button>
        </section>
      )}

      {tracks.length > 1 && (
        <section aria-labelledby="recent-h">
          <h2 id="recent-h" className="mb-2 text-lg font-semibold">Tocados recentemente</h2>
          <ul className="grid grid-cols-3 gap-3 desk:grid-cols-6">
            {tracks.slice(0, 6).map((t, i) => (
              <li key={t.id} className="min-w-0">
                <button type="button" className="block w-full text-left" onClick={() => playQueue(tracks, i, 'queue')}>
                  <Cover coverUrl={t.coverUrl} size={300} className="w-full rounded-lg" />
                  <span className="mt-1 block truncate text-sm font-medium">{t.title}</span>
                  <span className="block truncate text-xs text-muted">{t.artist.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {playlists.data && playlists.data.length > 0 && (
        <section aria-labelledby="pl-h">
          <h2 id="pl-h" className="mb-2 text-lg font-semibold">Suas playlists</h2>
          <div className={grid}>{playlists.data.slice(0, 6).map((p) => <PlaylistCard key={p.id} playlist={p} />)}</div>
        </section>
      )}

      {albums.data && albums.data.items.length > 0 && (
        <section aria-labelledby="al-h">
          <h2 id="al-h" className="mb-2 text-lg font-semibold">Adicionados recentemente</h2>
          <div className={grid}>{albums.data.items.map((a) => <AlbumCard key={a.id} album={a} />)}</div>
        </section>
      )}
      {albums.isSuccess && albums.data.items.length === 0 && <p className="text-muted">A biblioteca está vazia. Rode o scan na API.</p>}
      {albums.isError && <p role="alert" className="text-red-400">Não foi possível carregar a biblioteca.</p>}
    </div>
  )
}
