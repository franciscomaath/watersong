import { useFavorites } from '../api/queries'
import { PlayIcon } from '../components/Icons'
import { BackButton, Status } from '../components/PageHeader'
import { TrackRow } from '../components/TrackRow'
import { usePlayer } from '../player/store'

export default function Favorites() {
  const q = useFavorites()
  const playQueue = usePlayer((s) => s.playQueue)
  const tracks = q.data?.map((f) => f.track) ?? []
  return (
    <div className="p-4 desk:p-6">
      <BackButton />
      <h1 className="my-4 text-3xl font-bold">Favoritos</h1>
      <Status query={q}>
        {tracks.length === 0 ? <p className="text-muted">Toque no coração de uma faixa para guardá-la aqui.</p> : (
          <>
            <button type="button" aria-label="Tocar favoritos" className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-water text-on-water" onClick={() => playQueue(tracks, 0, 'playlist')}><PlayIcon width={28} height={28} /></button>
            {tracks.map((t, i) => <TrackRow key={t.id} track={t} onPlay={() => playQueue(tracks, i, 'playlist')} />)}
          </>
        )}
      </Status>
    </div>
  )
}
