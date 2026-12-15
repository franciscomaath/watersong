import { useParams } from 'react-router'
import { useArtist } from '../api/queries'
import { AlbumCard, grid } from '../components/Cards'
import { PlayIcon } from '../components/Icons'
import { BackButton, Status } from '../components/PageHeader'
import { TrackRow } from '../components/TrackRow'
import { usePlayer } from '../player/store'

export default function Artist() {
  const id = Number(useParams().id)
  const q = useArtist(id)
  const playQueue = usePlayer((s) => s.playQueue)
  const a = q.data
  return (
    <div className="flex flex-col gap-6 p-4 desk:p-6">
      <BackButton />
      <Status query={q}>
        {a && (
          <>
            <div>
              <h1 className="text-3xl font-bold">{a.name}</h1>
              <p className="text-muted">{a.albumCount} álbuns · {a.trackCount} faixas</p>
            </div>
            <button type="button" aria-label={`Tocar ${a.name}`} className="flex h-14 w-14 items-center justify-center rounded-full bg-water text-on-water" onClick={() => playQueue(a.tracks, 0, 'artist')}><PlayIcon width={28} height={28} /></button>
            <section aria-labelledby="ar-t"><h2 id="ar-t" className="mb-2 text-lg font-semibold">Faixas</h2>
              {a.tracks.map((t, i) => <TrackRow key={t.id} track={t} onPlay={() => playQueue(a.tracks, i, 'artist')} />)}
            </section>
            <section aria-labelledby="ar-a"><h2 id="ar-a" className="mb-2 text-lg font-semibold">Álbuns</h2>
              <div className={grid}>{a.albums.map((al) => <AlbumCard key={al.id} album={al} />)}</div>
            </section>
          </>
        )}
      </Status>
    </div>
  )
}
