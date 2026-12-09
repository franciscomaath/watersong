// TEMPORÁRIO (Tarefa 2): página de teste de áudio/Media Session no iOS.
// O app de verdade nasce na Tarefa 7 (player em Zustand, dados em TanStack Query);
// por isso aqui o estado ainda vive em useState e a lista vem de fetch direto.
import { useCallback, useEffect, useRef, useState } from 'react'

type Track = { id: number; title: string; format: string }

const ARTWORK = [
  { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
  { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
]

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '0:00'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

const iconButton =
  'flex h-12 w-12 items-center justify-center rounded-full bg-panel text-xl text-white active:bg-water active:text-black'

export default function App() {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [tracks, setTracks] = useState<Track[]>([])
  const [index, setIndex] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/dev/tracks')
      .then((r) => {
        if (r.status === 404) {
          return Promise.reject(
            new Error('HTTP 404 — a API precisa estar rodando com o perfil "dev" (SPRING_PROFILES_ACTIVE=dev)'),
          )
        }
        return r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))
      })
      .then((data: Track[]) => setTracks(data))
      .catch((e: Error) => setError(`Não foi possível listar as faixas: ${e.message}`))
  }, [])

  const playAt = useCallback(
    (i: number) => {
      const audio = audioRef.current
      const track = tracks[i]
      if (!audio || !track) return
      setIndex(i)
      setError(null)
      audio.src = `/api/stream/${track.id}`
      audio.play().catch((e: Error) => setError(`Falha ao tocar: ${e.message}`))
    },
    [tracks],
  )

  const next = useCallback(() => {
    if (tracks.length > 0) playAt(((index ?? -1) + 1) % tracks.length)
  }, [tracks.length, index, playAt])

  const previous = useCallback(() => {
    const audio = audioRef.current
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0
    } else if (tracks.length > 0) {
      playAt(((index ?? 0) - 1 + tracks.length) % tracks.length)
    }
  }, [tracks.length, index, playAt])

  const togglePlay = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    if (index === null) {
      playAt(0)
    } else if (audio.paused) {
      audio.play().catch((e: Error) => setError(`Falha ao tocar: ${e.message}`))
    } else {
      audio.pause()
    }
  }, [index, playAt])

  // Media Session: metadados e controles da tela de bloqueio
  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const track = index === null ? null : tracks[index]
    navigator.mediaSession.metadata = track
      ? new MediaMetadata({
          title: track.title,
          artist: 'Watersong',
          album: 'Teste iOS',
          artwork: ARTWORK,
        })
      : null
  }, [tracks, index])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const audio = audioRef.current
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', () => void audio?.play()],
      ['pause', () => audio?.pause()],
      ['previoustrack', previous],
      ['nexttrack', next],
      [
        'seekto',
        (d) => {
          if (audio && d.seekTime != null) audio.currentTime = d.seekTime
        },
      ],
      [
        'seekbackward',
        (d) => {
          if (audio) audio.currentTime = Math.max(0, audio.currentTime - (d.seekOffset ?? 10))
        },
      ],
      [
        'seekforward',
        (d) => {
          if (audio) audio.currentTime = audio.currentTime + (d.seekOffset ?? 10)
        },
      ],
    ]
    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler)
      } catch {
        // ação não suportada neste navegador
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          navigator.mediaSession.setActionHandler(action, null)
        } catch {
          // ignorar
        }
      }
    }
  }, [previous, next])

  function syncPositionState() {
    const audio = audioRef.current
    if (!audio) return
    setPosition(audio.currentTime)
    setDuration(Number.isFinite(audio.duration) ? audio.duration : 0)
    if ('mediaSession' in navigator && Number.isFinite(audio.duration) && audio.duration > 0) {
      try {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          playbackRate: audio.playbackRate,
          position: Math.min(audio.currentTime, audio.duration),
        })
      } catch {
        // posição inválida momentaneamente
      }
    }
  }

  const current = index === null ? null : tracks[index]

  return (
    <main className="mx-auto flex min-h-full max-w-xl flex-col gap-5 bg-ink p-4 pb-8">
      <header className="flex items-center gap-3">
        <img src="/favicon.svg" alt="" className="h-10 w-10" />
        <div>
          <h1 className="text-xl font-semibold text-water">Watersong</h1>
          <p className="text-sm text-neutral-300">Teste de áudio e tela de bloqueio</p>
        </div>
      </header>

      <audio
        ref={audioRef}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={syncPositionState}
        onLoadedMetadata={syncPositionState}
        onEnded={next}
        onError={() => setError('Erro ao carregar o áudio (ver aba Rede)')}
      />

      <section className="flex flex-col gap-3 rounded-2xl bg-panel p-4" aria-label="Player">
        <div className="min-h-12">
          <p className="truncate text-lg font-medium">{current ? current.title : 'Nenhuma faixa'}</p>
          <p className="text-sm text-neutral-300">
            {current ? current.format.toUpperCase() : 'Escolha uma faixa abaixo'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="w-12 text-right text-sm tabular-nums text-neutral-300">
            {formatTime(position)}
          </span>
          <input
            type="range"
            aria-label="Progresso da faixa"
            className="h-11 flex-1 accent-water"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(position, duration || 0)}
            disabled={!duration}
            onChange={(e) => {
              const audio = audioRef.current
              if (audio) audio.currentTime = Number(e.target.value)
            }}
          />
          <span className="w-12 text-sm tabular-nums text-neutral-300">{formatTime(duration)}</span>
        </div>

        <div className="flex items-center justify-center gap-5">
          <button type="button" aria-label="Faixa anterior" className={iconButton} onClick={previous}>
            ⏮
          </button>
          <button
            type="button"
            aria-label={playing ? 'Pausar' : 'Tocar'}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-water text-2xl text-black"
            onClick={togglePlay}
          >
            {playing ? '⏸' : '▶'}
          </button>
          <button type="button" aria-label="Próxima faixa" className={iconButton} onClick={next}>
            ⏭
          </button>
        </div>
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-red-950 p-3 text-sm text-red-200">
          {error}
        </p>
      )}

      <section aria-label="Faixas de teste">
        <ul className="flex flex-col gap-1">
          {tracks.map((t, i) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => playAt(i)}
                className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-3 text-left ${
                  i === index ? 'bg-panel text-water' : 'text-neutral-100 active:bg-panel'
                }`}
              >
                <span className="truncate">{t.title}</span>
                <span className="shrink-0 text-xs uppercase text-neutral-300">{t.format}</span>
              </button>
            </li>
          ))}
        </ul>
        {tracks.length === 0 && !error && (
          <p className="text-sm text-neutral-300">
            Sem faixas. Suba a API com o perfil <code>dev</code> para popular a lista.
          </p>
        )}
      </section>
    </main>
  )
}
