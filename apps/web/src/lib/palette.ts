import { useEffect, useState } from 'react'

export type Palette = [string, string, string]
export const DEFAULT_PALETTE: Palette = ['#0e7c74', '#7fe0d0', '#f6e7b4']
const cache = new Map<string, Palette>()

const hex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

/** Três cores dominantes da capa (mesma origem, então o canvas não fica "sujo"). */
async function extract(src: string): Promise<Palette> {
  const img = new Image()
  img.src = src
  await img.decode()
  const c = document.createElement('canvas')
  c.width = c.height = 24
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) return DEFAULT_PALETTE
  ctx.drawImage(img, 0, 0, 24, 24)
  const d = ctx.getImageData(0, 0, 24, 24).data
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>()
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i]!, g = d[i + 1]!, b = d[i + 2]!
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
    const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
    e.n++; e.r += r; e.g += g; e.b += b
    buckets.set(key, e)
  }
  const score = (e: { n: number; r: number; g: number; b: number }) => {
    const r = e.r / e.n, g = e.g / e.n, b = e.b / e.n
    const sat = Math.max(r, g, b) - Math.min(r, g, b)
    return e.n * (30 + sat)
  }
  const top = [...buckets.values()].sort((a, b) => score(b) - score(a))
  const picks: Palette = [...DEFAULT_PALETTE]
  const chosen: { r: number; g: number; b: number }[] = []
  for (const e of top) {
    const col = { r: e.r / e.n, g: e.g / e.n, b: e.b / e.n }
    const far = chosen.every((p) => Math.abs(p.r - col.r) + Math.abs(p.g - col.g) + Math.abs(p.b - col.b) > 90)
    if (far) chosen.push(col)
    if (chosen.length === 3) break
  }
  chosen.forEach((col, i) => (picks[i] = hex(col.r, col.g, col.b)))
  return picks
}

export function useCoverPalette(coverUrl: string | null): Palette {
  const [, bump] = useState(0)
  useEffect(() => {
    if (!coverUrl || cache.has(coverUrl)) return
    let alive = true
    extract(`${coverUrl}?size=96`)
      .then((p) => { cache.set(coverUrl, p); if (alive) bump((n) => n + 1) })
      .catch(() => { cache.set(coverUrl, DEFAULT_PALETTE) })
    return () => { alive = false }
  }, [coverUrl])
  return (coverUrl && cache.get(coverUrl)) || DEFAULT_PALETTE
}
