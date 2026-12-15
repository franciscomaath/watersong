import type { TrackDto } from '../api/types'

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

/** Selo de qualidade: `FLAC · 24 bit` ou `MP3 · 320 kbps`. */
export function qualityLabel(t: Pick<TrackDto, 'format' | 'bitDepth' | 'bitrate'>): string {
  const fmt = t.format.toUpperCase()
  return t.bitDepth ? `${fmt} · ${t.bitDepth} bit` : `${fmt} · ${t.bitrate} kbps`
}

export function coverSrc(coverUrl: string | null, size: 96 | 300 | 600): string | null {
  return coverUrl ? `${coverUrl}?size=${size}` : null
}
