import { ApiError, api } from '../api/client'
import { meKey } from '../api/queries'
import { queryClient } from '../api/queryClient'
import { audio } from './audio'
import { setupMediaSession } from './mediaSession'
import { beginPlay, finishPlay, finishPlayBeacon, pauseTick, resumeTick } from './plays'
import { currentTrack, usePlayer } from './store'

let started = false

/** Liga o <audio> ao store, ao histórico de plays e à Media Session. Chamar uma vez. */
export function startPlayerEngine() {
  if (started) return
  started = true
  const set = usePlayer.setState
  const get = usePlayer.getState

  audio.volume = get().volume

  // Troca de faixa: fecha o play anterior e abre um novo.
  let lastTrackId: number | null = null
  usePlayer.subscribe((s) => {
    const track = currentTrack(s)
    if (track?.id !== lastTrackId) {
      finishPlay()
      lastTrackId = track?.id ?? null
      if (track) beginPlay(track, s.source)
    }
  })

  audio.addEventListener('playing', () => {
    resumeTick()
    set({ playing: true })
  })
  audio.addEventListener('pause', () => {
    pauseTick()
    set({ playing: false })
  })
  audio.addEventListener('timeupdate', () => set({ position: audio.currentTime }))
  audio.addEventListener('durationchange', () => {
    if (Number.isFinite(audio.duration)) set({ duration: audio.duration })
  })
  audio.addEventListener('ended', () => {
    const { repeat, orderPos, order } = get()
    finishPlay()
    const track = currentTrack(get())
    if (repeat === 'one' && track) {
      beginPlay(track, get().source)
      audio.currentTime = 0
      void audio.play()
    } else if (orderPos + 1 < order.length || repeat === 'all') {
      lastTrackId = null // força novo registro mesmo se a fila tiver uma faixa só
      get().next()
    } else {
      get().next() // volta ao início, parado
    }
  })
  audio.addEventListener('error', () => {
    set({ error: 'Não foi possível carregar o áudio.' })
    // Se foi sessão expirada, o /me devolve 401 e o app vai para o login.
    api.get('/me').catch((e: unknown) => {
      if (e instanceof ApiError && e.status === 401) queryClient.setQueryData(meKey, null)
    })
  })

  window.addEventListener('pagehide', finishPlayBeacon)

  setupMediaSession()
}
