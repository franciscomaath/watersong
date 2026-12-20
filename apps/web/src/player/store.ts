import { create } from 'zustand'
import { dataSource } from '../api/source'
import type { PlaySource, TrackDto } from '../api/types'
import { audio } from './audio'

export type RepeatMode = 'off' | 'all' | 'one'
/** Filtro da rádio ativa; os próximos pedidos da tocagem infinita usam o mesmo. */
export type RadioFilter = { genre: string | null; decade: number | null }
const NO_FILTER: RadioFilter = { genre: null, decade: null }
const RADIO_LIMIT = 20
const RADIO_LOW = 2
const EXCLUDE_MAX = 500

type PlayerState = {
  queue: TrackDto[]
  /** Paralelo a `queue`: a faixa veio da rádio (tocagem infinita). */
  fromRadio: boolean[]
  radioFilter: RadioFilter
  /** "Continuar com músicas parecidas" (salvo no aparelho; ligado por padrão). */
  autoContinue: boolean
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
  /** Inicia a rádio (sem sementes) e toca; devolve false se não veio nenhuma faixa. */
  startRadio: (filter?: Partial<RadioFilter>) => Promise<boolean>
  setAutoContinue: (on: boolean) => void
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

/** Fonte do play da faixa atual: o que veio da rádio conta como "queue". */
export function currentSource(s: Pick<PlayerState, 'fromRadio' | 'order' | 'orderPos' | 'source'>): PlaySource {
  return s.fromRadio[s.order[s.orderPos] ?? -1] ? 'queue' : s.source
}

const savedVolume = Number(localStorage.getItem('ws-volume'))

export const usePlayer = create<PlayerState>((set, get) => {
  /** Chaves tocadas nesta sessão (a mais recente por último, até 500). */
  let played: string[] = []
  /** Muda quando a fila é trocada: resposta da rádio de uma fila antiga é descartada. */
  let queueGen = 0
  let inflight: Promise<number> | null = null
  /** A rádio já respondeu vazio para esta fila: não insiste a cada faixa. */
  let exhausted = false

  function load(orderPos: number, autoplay = true) {
    const { queue, order } = get()
    const track = queue[order[orderPos]!]
    if (!track) return
    set({ orderPos, position: 0, duration: track.durationMs / 1000, error: null })
    if (played[played.length - 1] !== track.trackKey) played = [...played, track.trackKey].slice(-EXCLUDE_MAX)
    audio.src = track.streamUrl
    if (autoplay) audio.play().catch((e: Error) => set({ error: `Falha ao tocar: ${e.message}` }))
    maybeExtend()
  }

  /** Busca mais faixas parecidas e acrescenta ao fim da fila. Resolve com quantas entraram. */
  function extend(): Promise<number> {
    if (inflight) return inflight
    const s = get()
    if (!s.autoContinue || s.repeat !== 'off' || s.queue.length === 0 || exhausted) return Promise.resolve(0)
    const gen = queueGen
    const exclude = [...new Set([...played, ...s.queue.map((t) => t.trackKey)])].slice(-EXCLUDE_MAX)
    inflight = dataSource
      .radioNext({ seedTrackKeys: played.slice(-5), excludeTrackKeys: exclude, genre: s.radioFilter.genre, decade: s.radioFilter.decade, limit: RADIO_LIMIT })
      .then((res) => {
        if (gen !== queueGen) return 0
        const have = new Set(get().queue.map((t) => t.trackKey))
        const fresh = res.filter((t) => !have.has(t.trackKey))
        if (fresh.length === 0) {
          exhausted = true
          return 0
        }
        const st = get()
        const base = st.queue.length
        set({
          queue: [...st.queue, ...fresh],
          fromRadio: [...st.fromRadio, ...fresh.map(() => true)],
          order: [...st.order, ...fresh.map((_, i) => base + i)],
        })
        return fresh.length
      })
      .catch(() => 0) // erro de rede não trava o player: tenta de novo na próxima troca de faixa
      .finally(() => {
        inflight = null
      })
    return inflight
  }

  function maybeExtend() {
    const { autoContinue, repeat, order, orderPos } = get()
    if (autoContinue && repeat === 'off' && order.length - orderPos - 1 <= RADIO_LOW) void extend()
  }

  function stopAtEnd() {
    // fim da fila: para na primeira faixa, sem tocar
    audio.pause()
    load(0, false)
  }

  return {
    queue: [],
    fromRadio: [],
    radioFilter: NO_FILTER,
    autoContinue: localStorage.getItem('ws-radio') !== '0',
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
      queueGen++
      exhausted = false
      set({ queue: tracks, fromRadio: tracks.map(() => false), radioFilter: NO_FILTER, order, source })
      load(get().shuffle ? 0 : startIndex)
    },

    startRadio: async (filter = {}) => {
      const f: RadioFilter = { genre: filter.genre ?? null, decade: filter.decade ?? null }
      const tracks = await dataSource.radioNext({ seedTrackKeys: [], excludeTrackKeys: [], genre: f.genre, decade: f.decade, limit: RADIO_LIMIT })
      if (tracks.length === 0) return false
      get().playQueue(tracks, 0, 'queue')
      // o filtro fica no contexto da fila para os próximos pedidos
      set({ radioFilter: f })
      return true
    },

    setAutoContinue: (on) => {
      localStorage.setItem('ws-radio', on ? '1' : '0')
      exhausted = false
      set({ autoContinue: on })
      if (on) maybeExtend()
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
      else if (get().autoContinue && repeat === 'off' && !exhausted) {
        // Fim da fila com a rádio ainda a caminho (ou nunca pedida): espera e segue; sem faixas, para.
        const gen = queueGen
        void extend().then((added) => {
          if (gen !== queueGen) return
          if (added > 0) load(orderPos + 1)
          else stopAtEnd()
        })
      } else stopAtEnd()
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
      exhausted = false
      set({ repeat: next })
      maybeExtend()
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
      queueGen++
      set({ queue: [], fromRadio: [], radioFilter: NO_FILTER, order: [], orderPos: 0, playing: false, position: 0, duration: 0 })
    },
  }
})

export function currentTrack(s: Pick<PlayerState, 'queue' | 'order' | 'orderPos'>): TrackDto | null {
  return s.queue[s.order[s.orderPos] ?? -1] ?? null
}
