import { audio } from './audio'
import { currentTrack, usePlayer } from './store'

function safeHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
  try {
    navigator.mediaSession.setActionHandler(action, handler)
  } catch {
    // ação não suportada neste navegador
  }
}

/** Metadados com capa, controles da tela de bloqueio e posição (importante no iOS). */
export function setupMediaSession() {
  if (!('mediaSession' in navigator)) return
  const get = usePlayer.getState

  safeHandler('play', () => get().play())
  safeHandler('pause', () => get().pause())
  safeHandler('previoustrack', () => get().previous())
  safeHandler('nexttrack', () => get().next())
  safeHandler('seekto', (d) => {
    if (d.seekTime != null) get().seek(d.seekTime)
  })
  safeHandler('seekbackward', (d) => get().seek(Math.max(0, audio.currentTime - (d.seekOffset ?? 10))))
  safeHandler('seekforward', (d) => get().seek(audio.currentTime + (d.seekOffset ?? 10)))

  let lastId: number | null = null
  usePlayer.subscribe((s) => {
    const track = currentTrack(s)
    if (track?.id === lastId) return
    lastId = track?.id ?? null
    navigator.mediaSession.metadata = track
      ? new MediaMetadata({
          title: track.title,
          artist: track.artist.name,
          album: track.album.title,
          artwork: track.coverUrl
            ? [96, 300, 600].map((size) => ({
                src: `${track.coverUrl}?size=${size}`,
                sizes: `${size}x${size}`,
                type: 'image/jpeg',
              }))
            : [
                { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
              ],
        })
      : null
  })

  usePlayer.subscribe((s, prev) => {
    if (s.playing !== prev.playing) {
      navigator.mediaSession.playbackState = s.playing ? 'playing' : 'paused'
    }
  })

  function syncPositionState() {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return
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
  for (const ev of ['loadedmetadata', 'durationchange', 'seeked', 'play', 'pause', 'ratechange'] as const) {
    audio.addEventListener(ev, syncPositionState)
  }
}
