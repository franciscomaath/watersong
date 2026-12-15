import { Link } from 'react-router'
import { qualityLabel } from '../lib/format'
import { currentTrack, usePlayer } from '../player/store'
import { Cover } from '../components/Cover'
import { QueueIcon } from '../components/Icons'
import { BackButton } from '../components/PageHeader'
import { ProgressBar, TransportControls } from '../components/PlayerControls'
import { AddToPlaylistButton, FavButton } from '../components/TrackRow'

/** Degradê escuro fixo (no MVP a cor não vem da capa). */
export default function NowPlaying() {
  const track = usePlayer(currentTrack)
  return (
    <div className="flex min-h-full flex-col gap-5 bg-gradient-to-b from-[#12333a] via-[#0b1c22] to-black p-4 text-white desk:p-8">
      <BackButton />
      {!track ? (
        <p className="m-auto text-white/80">Nada tocando. Escolha uma faixa para começar.</p>
      ) : (
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5">
          <Cover coverUrl={track.coverUrl} size={600} className="w-full rounded-2xl shadow-2xl" />
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-2xl font-bold">{track.title}</h1>
              <Link to={`/artist/${track.artist.id}`} className="block truncate text-white/80 hover:underline">{track.artist.name}</Link>
            </div>
            <FavButton track={track} />
            <AddToPlaylistButton track={track} />
          </div>
          <span className="w-fit rounded-full border border-white/40 px-3 py-1 text-xs font-semibold tracking-wide">{qualityLabel(track)}</span>
          <ProgressBar />
          <TransportControls />
          <Link to="/queue" className="mx-auto flex min-h-11 items-center gap-2 px-4 font-medium text-white/90"><QueueIcon />Fila</Link>
        </div>
      )}
    </div>
  )
}
