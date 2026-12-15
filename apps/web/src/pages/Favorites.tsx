import { useFavorites } from '../api/queries'
import { PlayBig } from '../components/Band'
import { Icon } from '../components/Icons'
import { Status } from '../components/PageHeader'
import { TrackRow } from '../components/TrackRow'
import { usePlayer } from '../player/store'

export default function Favorites() {
  const q = useFavorites()
  const playQueue = usePlayer((s) => s.playQueue)
  const tracks = q.data?.map((f) => f.track) ?? []
  return (
    <div>
      <div className="-mt-14 flex items-end gap-5 px-4 pb-6 pt-20 desk:px-6" style={{ background: 'linear-gradient(180deg, color-mix(in srgb, var(--heart) 45%, var(--s1)), var(--s1))' }}>
        <span className="flex h-36 w-36 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--heart)] to-[var(--acc)] text-white shadow-2xl desk:h-48 desk:w-48"><Icon name="heart" className="!h-14 !w-14" /></span>
        <div><p className="text-xs font-bold uppercase tracking-wider">Playlist</p><h1 className="text-3xl font-extrabold tracking-tight desk:text-5xl">Favoritos</h1></div>
      </div>
      <div className="px-3 pb-6 desk:px-6">
        <Status query={q}>
          {tracks.length === 0 ? <p className="p-2 text-muted">Toque no coração de uma faixa para guardá-la aqui.</p> : (
            <>
              <div className="mb-3 px-1"><PlayBig label="Tocar favoritos" onClick={() => playQueue(tracks, 0, 'playlist')} /></div>
              {tracks.map((t, i) => <TrackRow key={t.id} track={t} onPlay={() => playQueue(tracks, i, 'playlist')} />)}
            </>
          )}
        </Status>
      </div>
    </div>
  )
}
