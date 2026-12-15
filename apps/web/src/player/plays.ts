import type { PlayRequest, PlaySource, TrackDto } from '../api/types'
import { api } from '../api/client'
import { queryClient } from '../api/queryClient'
import { recentPlaysKey } from '../api/queries'

// Um registro por reprodução (contrato 3.5). `playedMs` soma só os trechos em que
// o áudio realmente tocou (relógio de parede), então pular na barra não conta.

type Session = {
  trackId: number
  source: PlaySource
  startedAt: string
  playedMs: number
  tickStart: number | null
}

let session: Session | null = null

export function beginPlay(track: TrackDto, source: PlaySource) {
  session = {
    trackId: track.id,
    source,
    startedAt: new Date().toISOString(),
    playedMs: 0,
    tickStart: null,
  }
}

export function resumeTick() {
  if (session && session.tickStart === null) session.tickStart = performance.now()
}

export function pauseTick() {
  if (session && session.tickStart !== null) {
    session.playedMs += performance.now() - session.tickStart
    session.tickStart = null
  }
}

function takeSession(): PlayRequest | null {
  if (!session) return null
  pauseTick()
  const s = session
  session = null
  if (s.playedMs < 1000) return null // cliques acidentais não entram no histórico
  return {
    trackId: s.trackId,
    source: s.source,
    startedAt: s.startedAt,
    playedMs: Math.round(s.playedMs),
  }
}

/** Encerra a reprodução atual (fim, troca de faixa). */
export function finishPlay() {
  const body = takeSession()
  if (!body) return
  api
    .post<{ id: number }>('/plays', body)
    .then(() => queryClient.invalidateQueries({ queryKey: recentPlaysKey }))
    .catch(() => {
      // histórico é best-effort; não interrompe a música
    })
}

/** Encerra ao fechar/ocultar a página: sendBeacon leva o cookie e sobrevive ao unload. */
export function finishPlayBeacon() {
  const body = takeSession()
  if (!body) return
  const blob = new Blob([JSON.stringify(body)], { type: 'application/json' })
  navigator.sendBeacon('/api/plays', blob)
}
