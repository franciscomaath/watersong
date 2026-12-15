// Mocks de DEV (VITE_MOCK=true), seguindo docs/api-contract.md. Nunca entram no build.
import { http, HttpResponse } from 'msw'
import type { AlbumRef, AlbumSummaryDto, ArtistRef, ArtistSummaryDto, Page, PlaylistSummaryDto, RecentPlayDto, TrackDto, UserDto } from '../api/types'

const user: UserDto = { id: 1, username: 'francisco', displayName: 'Francisco' }
let logged = localStorage.getItem('mock-session') === '1'

let scanStartedAt = 0
function scanStatus() {
  const running = Date.now() - scanStartedAt < 3000
  const n = Math.min(12, Math.floor((Date.now() - scanStartedAt) / 250))
  return {
    state: running ? 'running' : 'idle',
    startedAt: scanStartedAt ? new Date(scanStartedAt).toISOString() : null,
    finishedAt: running || !scanStartedAt ? null : new Date(scanStartedAt + 3000).toISOString(),
    filesSeen: scanStartedAt ? (running ? n : 12) : 0,
    filesProcessed: scanStartedAt ? (running ? n : 12) : 0,
    filesSkipped: 0,
    errors: 0,
    lastError: null,
  }
}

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

const albumSummary = (id: number): AlbumSummaryDto => {
  const a = albums.find((x) => x.id === id)!
  const ts = tracks.filter((t) => t.album.id === id)
  return { id, title: a.title, artist: a.artist, year: a.year, trackCount: ts.length, durationMs: ts.reduce((n, t) => n + t.durationMs, 0), coverUrl: `/api/covers/${id}` }
}
const artistSummary = (a: ArtistRef): ArtistSummaryDto => {
  const als = albums.filter((x) => x.artist.id === a.id)
  return { id: a.id, name: a.name, albumCount: als.length, trackCount: tracks.filter((t) => t.artist.id === a.id).length, coverUrl: `/api/covers/${als[0]!.id}` }
}
const norm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

type MockPlaylist = { id: number; name: string; createdAt: string; trackIds: number[] }
const playlists: MockPlaylist[] = []
let nextPlaylist = 1
const playlistSummary = (p: MockPlaylist): PlaylistSummaryDto => {
  const ts = p.trackIds.map((id) => tracks.find((t) => t.id === id)!)
  return { id: p.id, name: p.name, createdAt: p.createdAt, trackCount: ts.length, durationMs: ts.reduce((n, t) => n + t.durationMs, 0), coverUrls: [...new Set(ts.map((t) => t.coverUrl!))].slice(0, 4) }
}
const playlistDetail = (p: MockPlaylist) => ({ ...playlistSummary(p), tracks: p.trackIds.map((id, position) => ({ position, track: tracks.find((t) => t.id === id)! })) })
const notFound = () => HttpResponse.json({ status: 404, title: 'Not Found' }, { status: 404 })
type Ctx = { request: Request; params: Record<string, string | readonly string[] | undefined> }
const guard = (fn: (c: Ctx) => Response | Promise<Response>) => (c: Ctx) => (logged ? fn(c) : unauthorized())
const noContent = () => new HttpResponse(null, { status: 204 })
const badRequest = () => HttpResponse.json({ status: 400, title: 'Bad Request' }, { status: 400 })
const findPlaylist = (params: Ctx['params']) => playlists.find((x) => x.id === Number(params.id))

const catalogHandlers = [
  http.get('/api/library/scan/status', guard(() => HttpResponse.json(scanStatus()))),
  http.post('/api/library/scan', guard(() => { scanStartedAt = Date.now(); return HttpResponse.json(scanStatus(), { status: 202 }) })),
  http.get('/api/albums', guard(() => HttpResponse.json(page(albums.map((a) => albumSummary(a.id)))))),
  http.get('/api/albums/:id', guard(({ params }) => {
    const id = Number(params.id)
    return albums.some((a) => a.id === id) ? HttpResponse.json({ ...albumSummary(id), tracks: tracks.filter((t) => t.album.id === id) }) : notFound()
  })),
  http.get('/api/artists', guard(() => HttpResponse.json(page(artists.map(artistSummary))))),
  http.get('/api/artists/:id', guard(({ params }) => {
    const a = artists.find((x) => x.id === Number(params.id))
    return a ? HttpResponse.json({ ...artistSummary(a), albums: albums.filter((x) => x.artist.id === a.id).map((x) => albumSummary(x.id)), tracks: tracks.filter((t) => t.artist.id === a.id) }) : notFound()
  })),
  http.get('/api/search', guard(({ request }) => {
    const q = norm(new URL(request.url).searchParams.get('q') ?? '').trim()
    if (!q) return HttpResponse.json({ artists: [], albums: [], tracks: [] })
    return HttpResponse.json({
      artists: artists.filter((a) => norm(a.name).includes(q)).map(artistSummary),
      albums: albums.filter((a) => norm(a.title).includes(q)).map((a) => albumSummary(a.id)),
      tracks: tracks.filter((t) => norm(t.title).includes(q)),
    })
  })),
  http.get('/api/favorites', guard(() => HttpResponse.json(tracks.filter((t) => t.favorite).map((track) => ({ addedAt: new Date().toISOString(), track }))))),
  http.put('/api/favorites/:id', guard(({ params }) => { const t = tracks.find((x) => x.id === Number(params.id)); if (!t) return notFound(); t.favorite = true; return noContent() })),
  http.delete('/api/favorites/:id', guard(({ params }) => { const t = tracks.find((x) => x.id === Number(params.id)); if (!t) return notFound(); t.favorite = false; return noContent() })),
  http.get('/api/playlists', guard(() => HttpResponse.json([...playlists].reverse().map(playlistSummary)))),
  http.post('/api/playlists', guard(async ({ request }) => {
    const name = ((await request.json()) as { name?: string }).name?.trim() ?? ''
    if (!name || name.length > 100) return badRequest()
    const p = { id: nextPlaylist++, name, createdAt: new Date().toISOString(), trackIds: [] }
    playlists.push(p)
    return HttpResponse.json(playlistSummary(p), { status: 201 })
  })),
  http.get('/api/playlists/:id', guard(({ params }) => { const p = findPlaylist(params); return p ? HttpResponse.json(playlistDetail(p)) : notFound() })),
  http.patch('/api/playlists/:id', guard(async ({ request, params }) => {
    const p = findPlaylist(params); if (!p) return notFound()
    const name = ((await request.json()) as { name?: string }).name?.trim() ?? ''
    if (!name || name.length > 100) return badRequest()
    p.name = name
    return HttpResponse.json(playlistSummary(p))
  })),
  http.delete('/api/playlists/:id', guard(({ params }) => { const p = findPlaylist(params); if (!p) return notFound(); playlists.splice(playlists.indexOf(p), 1); return noContent() })),
  http.post('/api/playlists/:id/tracks', guard(async ({ request, params }) => {
    const p = findPlaylist(params); if (!p) return notFound()
    const ids = ((await request.json()) as { trackIds?: number[] }).trackIds ?? []
    if (!ids.length) return badRequest()
    if (ids.some((i) => !tracks.some((t) => t.id === i))) return notFound()
    p.trackIds.push(...ids)
    return HttpResponse.json(playlistDetail(p))
  })),
  http.delete('/api/playlists/:id/tracks/:pos', guard(({ params }) => { const p = findPlaylist(params); const pos = Number(params.pos); if (!p || pos >= p.trackIds.length) return notFound(); p.trackIds.splice(pos, 1); return noContent() })),
]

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
  ...catalogHandlers,
]
