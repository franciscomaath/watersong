import { create } from 'zustand'
import type { PlaySource, TrackDto } from '../api/types'
import { audio } from './audio'

export type RepeatMode = 'off' | 'all' | 'one'

type PlayerState = {
  queue: TrackDto[]
  /** Ordem de reprodução: índices em `queue` (identidade, ou embaralhada). */
  order: number[]
  orderPos: number
  source: PlaySource
  playing: boolean
  position: number
  duration: number
  shuffle: boolean
  repeat: RepeatMode
  volume: number
  error: string | null

  playQueue: (tracks: TrackDto[], startIndex: number, source: PlaySource) => void
  toggle: () => void
  play: () => void
  pause: () => void
  next: () => void
  previous: () => void
  seek: (seconds: number) => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  setVolume: (v: number) => void
  stop: () => void
  jumpTo: (orderPos: number) => void
}

function identity(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i)
}

/** Embaralha mantendo `first` na frente. */
function shuffled(n: number, first: number): number[] {
  const rest = identity(n).filter((i) => i !== first)
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[rest[i], rest[j]] = [rest[j]!, rest[i]!]
  }
  return n > 0 ? [first, ...rest] : []
}

const savedVolume = Number(localStorage.getItem('ws-volume'))

export const usePlayer = create<PlayerState>((set, get) => {
  function load(orderPos: number, autoplay = true) {
    const { queue, order } = get()
    const track = queue[order[orderPos]!]
    if (!track) return
    set({ orderPos, position: 0, duration: track.durationMs / 1000, error: null })
    audio.src = track.streamUrl
    if (autoplay) audio.play().catch((e: Error) => set({ error: `Falha ao tocar: ${e.message}` }))
  }

  return {
    queue: [],
    order: [],
    orderPos: 0,
    source: 'queue',
    playing: false,
    position: 0,
    duration: 0,
    shuffle: localStorage.getItem('ws-shuffle') === '1',
    repeat: (localStorage.getItem('ws-repeat') as RepeatMode | null) ?? 'off',
    volume: Number.isFinite(savedVolume) && savedVolume > 0 ? Math.min(savedVolume, 1) : 1,
    error: null,

    playQueue: (tracks, startIndex, source) => {
      const order = get().shuffle ? shuffled(tracks.length, startIndex) : identity(tracks.length)
      set({ queue: tracks, order, source })
      load(get().shuffle ? 0 : startIndex)
    },

    play: () => {
      if (!audio.src) return
      audio.play().catch((e: Error) => set({ error: `Falha ao tocar: ${e.message}` }))
    },
    pause: () => audio.pause(),
    toggle: () => {
      const { queue, playing } = get()
      if (queue.length === 0) return
      if (playing) get().pause()
      else get().play()
    },

    next: () => {
      const { order, orderPos, repeat } = get()
      if (order.length === 0) return
      if (orderPos + 1 < order.length) load(orderPos + 1)
      else if (repeat === 'all') load(0)
      else {
        // fim da fila: para na primeira faixa, sem tocar
        audio.pause()
        load(0, false)
      }
    },

    previous: () => {
      const { order, orderPos, repeat } = get()
      if (order.length === 0) return
      if (audio.currentTime > 3) audio.currentTime = 0
      else if (orderPos > 0) load(orderPos - 1)
      else if (repeat === 'all') load(order.length - 1)
      else audio.currentTime = 0
    },

    seek: (seconds) => {
      audio.currentTime = seconds
      set({ position: seconds })
    },

    toggleShuffle: () => {
      const { shuffle, queue, order, orderPos } = get()
      const next = !shuffle
      localStorage.setItem('ws-shuffle', next ? '1' : '0')
      const current = order[orderPos] ?? 0
      if (next) set({ shuffle: next, order: shuffled(queue.length, current), orderPos: 0 })
      else set({ shuffle: next, order: identity(queue.length), orderPos: current })
    },

    cycleRepeat: () => {
      const next: RepeatMode = { off: 'all', all: 'one', one: 'off' }[get().repeat] as RepeatMode
      localStorage.setItem('ws-repeat', next)
      set({ repeat: next })
    },

    setVolume: (v) => {
      localStorage.setItem('ws-volume', String(v))
      audio.volume = v
      set({ volume: v })
    },

    jumpTo: (orderPos) => load(orderPos),

    stop: () => {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      set({ queue: [], order: [], orderPos: 0, playing: false, position: 0, duration: 0 })
    },
  }
})

export function currentTrack(s: Pick<PlayerState, 'queue' | 'order' | 'orderPos'>): TrackDto | null {
  return s.queue[s.order[s.orderPos] ?? -1] ?? null
}
