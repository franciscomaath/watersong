import { useParams } from 'react-router'
import { useArtist } from '../api/queries'
import { AlbumCard, grid } from '../components/Cards'
import { Band, PlayBig } from '../components/Band'
import { Cover } from '../components/Cover'
import { Status } from '../components/PageHeader'
import { TrackRow } from '../components/TrackRow'
import { usePlayer } from '../player/store'

export default function Artist() {
  const id = Number(useParams().id)
  const q = useArtist(id)
  const playQueue = usePlayer((s) => s.playQueue)
  const a = q.data
  return (
    <Status query={q}>
        {a && (
          <>
            <Band coverUrl={a.coverUrl}>
              <Cover hero coverUrl={a.coverUrl} size={300} className="w-40 rounded-full shadow-[0_20px_50px_rgba(0,0,0,0.45)] desk:w-52" />
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider">Artista</p>
                <h1 className="break-words text-3xl font-extrabold tracking-tight desk:text-5xl">{a.name}</h1>
                <p className="text-muted">{a.albumCount} álbuns · {a.trackCount} faixas</p>
              </div>
            </Band>
            <div className="flex flex-col gap-6 px-3 pb-6 desk:px-6">
            <div className="px-1"><PlayBig label={`Tocar ${a.name}`} onClick={() => playQueue(a.tracks, 0, 'artist')} /></div>
            <section aria-labelledby="ar-t"><h2 id="ar-t" className="mb-2 text-lg font-extrabold">Faixas</h2>
              {a.tracks.map((t, i) => <TrackRow key={t.id} track={t} onPlay={() => playQueue(a.tracks, i, 'artist')} />)}
            </section>
            <section aria-labelledby="ar-a"><h2 id="ar-a" className="mb-2 text-lg font-extrabold">Álbuns</h2>
              <div className={grid}>{a.albums.map((al) => <AlbumCard key={al.id} album={al} />)}</div>
            </section>
            </div>
          </>
        )}
      </Status>
  )
}
