// Mocks de DEV (VITE_MOCK=true), seguindo docs/api-contract.md. Nunca entram no build.
import { http, HttpResponse } from 'msw'
import type { AlbumRef, ArtistRef, Page, RecentPlayDto, TrackDto, UserDto } from '../api/types'

const user: UserDto = { id: 1, username: 'francisco', displayName: 'Francisco' }
let logged = localStorage.getItem('mock-session') === '1'

const artists: ArtistRef[] = [
  { id: 7, name: 'Djavan' },
  { id: 8, name: 'Marisa Monte' },
]
const albums: (AlbumRef & { artist: ArtistRef; year: number })[] = [
  { id: 12, title: 'Luz', artist: artists[0]!, year: 1982 },
  { id: 13, title: 'Mais', artist: artists[1]!, year: 1991 },
]
const titles = ['Açaí', 'Correnteza', 'Fato Consumado', 'Ainda é Cedo', 'Beija Flor', 'Segue o Seco']
const tracks: TrackDto[] = titles.map((title, i) => {
  const album = albums[i % 2]!
  const lossless = i % 2 === 0
  return {
    id: 301 + i,
    title,
    artist: album.artist,
    album: { id: album.id, title: album.title },
    trackNo: Math.floor(i / 2) + 1,
    discNo: 1,
    durationMs: 20_000 + i * 3000, // curtas, para testar o fim da faixa
    genre: 'MPB',
    year: album.year,
    format: lossless ? 'flac' : 'mp3',
    bitrate: lossless ? 1010 : 320,
    sampleRate: 44100,
    bitDepth: lossless ? 16 : null,
    coverUrl: `/api/covers/${album.id}`,
    streamUrl: `/api/stream/${301 + i}`,
    favorite: false,
  }
})
const recent: RecentPlayDto[] = []

const unauthorized = () =>
  HttpResponse.json({ status: 401, title: 'Unauthorized' }, { status: 401 })

function page<T>(items: T[]): Page<T> {
  return { items, page: 0, size: 50, total: items.length }
}

/** WAV mono 8 kHz com um tom; suficiente para testar play, pausa e fim da faixa. */
function wav(seconds: number, freq: number): Uint8Array {
  const rate = 8000
  const n = rate * seconds
  const buf = new ArrayBuffer(44 + n)
  const v = new DataView(buf)
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true)
  str(36, 'data'); v.setUint32(40, n, true)
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128 + Math.round(40 * Math.sin((2 * Math.PI * freq * i) / rate)))
  return new Uint8Array(buf)
}

export const handlers = [
  http.post('/api/auth/login', async ({ request }) => {
    const body = (await request.json()) as { username?: string; password?: string }
    if (!body.username || !body.password) return HttpResponse.json({ status: 400 }, { status: 400 })
    if (body.password !== 'watersong') return unauthorized()
    logged = true
    localStorage.setItem('mock-session', '1')
    return HttpResponse.json(user)
  }),
  http.post('/api/auth/logout', () => {
    logged = false
    localStorage.removeItem('mock-session')
    return new HttpResponse(null, { status: 204 })
  }),
  http.get('/api/me', () => (logged ? HttpResponse.json(user) : unauthorized())),
  http.get('/api/tracks', () => (logged ? HttpResponse.json(page(tracks)) : unauthorized())),
  http.get('/api/plays/recent', () => (logged ? HttpResponse.json(recent) : unauthorized())),
  http.post('/api/plays', async ({ request }) => {
    if (!logged) return unauthorized()
    const body = (await request.json()) as { trackId: number; source: RecentPlayDto['source'] }
    const track = tracks.find((t) => t.id === body.trackId)
    if (!track) return HttpResponse.json({ status: 404 }, { status: 404 })
    const at = recent.findIndex((r) => r.track.id === track.id)
    if (at >= 0) recent.splice(at, 1)
    recent.unshift({ playedAt: new Date().toISOString(), source: body.source, track })
    return HttpResponse.json({ id: Date.now() }, { status: 201 })
  }),
  http.get('/api/covers/:id', ({ params }) => {
    const hue = (Number(params.id) * 47) % 360
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="hsl(${hue} 55% 35%)"/><circle cx="5" cy="5" r="2.5" fill="hsl(${hue} 70% 65%)"/></svg>`
    return new HttpResponse(svg, { headers: { 'Content-Type': 'image/svg+xml' } })
  }),
  http.get('/api/stream/:id', ({ request, params }) => {
    if (!logged) return unauthorized()
    const track = tracks.find((t) => t.id === Number(params.id))
    if (!track) return HttpResponse.json({ status: 404 }, { status: 404 })
    const data = wav(track.durationMs / 1000, 220 + (track.id % 6) * 55)
    const range = /bytes=(\d+)-(\d*)/.exec(request.headers.get('range') ?? '')
    const headers = { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes' }
    if (!range) return new HttpResponse(data, { headers })
    const start = Number(range[1])
    const end = range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1
    return new HttpResponse(data.slice(start, end + 1), {
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${data.length}` },
    })
  }),
]
