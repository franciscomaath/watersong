import { useParams } from 'react-router'
import { useAlbum } from '../api/queries'
import { Cover } from '../components/Cover'
import { PlayIcon } from '../components/Icons'
import { BackButton, Status } from '../components/PageHeader'
import { TrackRow } from '../components/TrackRow'
import { usePlayer } from '../player/store'

export default function Album() {
  const id = Number(useParams().id)
  const q = useAlbum(id)
  const playQueue = usePlayer((s) => s.playQueue)
  const a = q.data
  return (
    <div className="p-4 desk:p-6">
      <BackButton />
      <Status query={q}>
        {a && (
          <>
            <div className="my-4 flex flex-col items-center gap-4 desk:flex-row desk:items-end">
              <Cover coverUrl={a.coverUrl} size={300} className="w-48 rounded-xl desk:w-56" />
              <div className="min-w-0 text-center desk:text-left">
                <h1 className="text-3xl font-bold">{a.title}</h1>
                <p className="text-muted">{a.artist.name}{a.year ? ` · ${a.year}` : ''} · {a.trackCount} faixas</p>
              </div>
            </div>
            <button type="button" aria-label={`Tocar ${a.title}`} className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-water text-on-water" onClick={() => playQueue(a.tracks, 0, 'album')}><PlayIcon width={28} height={28} /></button>
            {a.tracks.map((t, i) => <TrackRow key={t.id} track={t} showCover={false} onPlay={() => playQueue(a.tracks, i, 'album')} />)}
          </>
        )}
      </Status>
    </div>
  )
}
