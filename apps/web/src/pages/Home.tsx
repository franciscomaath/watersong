import { useRecentPlays, useTracks } from '../api/queries'
import { TrackRow } from '../components/TrackRow'
import { usePlayer } from '../player/store'

// Versão inicial (tarefa 7): só o necessário para tocar. O Início completo vem na tarefa 8.
export default function Home() {
  const recent = useRecentPlays(10)
  const tracks = useTracks('recent', 50)
  const playQueue = usePlayer((s) => s.playQueue)
  const recentTracks = recent.data?.map((r) => r.track) ?? []

  return (
    <div className="flex flex-col gap-6 p-4">
      <h1 className="text-2xl font-bold">Início</h1>
      {recentTracks.length > 0 && (
        <section aria-labelledby="recent-h">
          <h2 id="recent-h" className="mb-2 text-lg font-semibold">Continuar ouvindo</h2>
          {recentTracks.map((t, i) => (
            <TrackRow key={t.id} track={t} onPlay={() => playQueue(recentTracks, i, 'queue')} />
          ))}
        </section>
      )}
      <section aria-labelledby="tracks-h">
        <h2 id="tracks-h" className="mb-2 text-lg font-semibold">Adicionadas recentemente</h2>
        {tracks.isPending && <p className="text-muted">Carregando…</p>}
        {tracks.isError && <p role="alert" className="text-red-400">Não foi possível carregar as faixas.</p>}
        {tracks.data?.items.length === 0 && <p className="text-muted">A biblioteca está vazia. Rode o scan na API.</p>}
        {tracks.data?.items.map((t, i) => (
          <TrackRow key={t.id} track={t} onPlay={() => playQueue(tracks.data.items, i, 'queue')} />
        ))}
      </section>
    </div>
  )
}
