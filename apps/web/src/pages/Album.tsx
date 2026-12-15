import { useParams } from 'react-router'
import { useAlbum } from '../api/queries'
import { Band, PlayBig } from '../components/Band'
import { Cover } from '../components/Cover'
import { Status } from '../components/PageHeader'
import { TLink } from '../components/TLink'
import { TrackRow } from '../components/TrackRow'
import { usePlayer } from '../player/store'

export default function Album() {
  const id = Number(useParams().id)
  const q = useAlbum(id)
  const playQueue = usePlayer((s) => s.playQueue)
  const a = q.data
  return (
    <Status query={q}>
      {a && (
        <>
          <Band coverUrl={a.coverUrl}>
            <Cover hero coverUrl={a.coverUrl} size={600} className="w-44 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.45)] desk:w-56" />
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider">Álbum</p>
              <h1 className="break-words text-3xl font-extrabold tracking-tight desk:text-5xl">{a.title}</h1>
              <p className="mt-1 text-muted"><TLink to={`/artist/${a.artist.id}`} className="font-bold text-fg hover:underline">{a.artist.name}</TLink>{a.year ? ` · ${a.year}` : ''} · {a.trackCount} faixas</p>
            </div>
          </Band>
          <div className="px-3 pb-6 desk:px-6">
            <div className="mb-3 px-1"><PlayBig label={`Tocar ${a.title}`} onClick={() => playQueue(a.tracks, 0, 'album')} /></div>
            {a.tracks.map((t, i) => <TrackRow key={t.id} track={t} index={i} showCover={false} onPlay={() => playQueue(a.tracks, i, 'album')} />)}
          </div>
        </>
      )}
    </Status>
  )
}
