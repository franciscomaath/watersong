/** O único elemento <audio> nativo do app (sem Web Audio API: segundo plano no iOS). */
export const audio = new Audio()
audio.preload = 'metadata'
