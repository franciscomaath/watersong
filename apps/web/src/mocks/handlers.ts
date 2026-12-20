// Mocks de DEV (VITE_MOCK=true), tipados a partir de docs/api-contract.md (v2). Nunca entram no build.
// Chaves do localStorage para testar estados: mock-remote=1 (acesso de fora: Configurações 403, localAccess false),
// mock-setup=0 (primeira execução pendente: mostra o assistente).
import { http, HttpResponse } from 'msw'
import type {
  AlbumRef,
  AlbumSummaryDto,
  ArtistRef,
  ArtistSummaryDto,
  FavoriteDto,
  Page,
  PlaylistDetailDto,
  PlaylistItemDto,
  PlaylistSummaryDto,
  ProfileDto,
  RecentPlayDto,
  ResolvedTrack,
  RootDto,
  ScanStatusDto,
  SetupRequest,
  SyncStatusDto,
  SystemSettingsDto,
  TrackDto,
  UserDto,
} from '../api/types'

const remote = () => localStorage.getItem('mock-remote') === '1'
const profiles: ProfileDto[] = [
  { id: '01940f3a-7c2e-7b4d-9a51-2f6c0e8d1a22', username: 'francisco', displayName: 'Francisco', hasPin: true },
  { id: '01940f3a-7c2e-7b4d-9a51-2f6c0e8d1a23', username: 'pai', displayName: 'Pai', hasPin: false },
]
/** PIN de cada perfil (mock: francisco = 1234). Erros seguidos no remoto: 5 = bloqueio de 5 min. */
const pins = new Map<string, string>([[profiles[0]!.id, '1234']])
const pinFails = new Map<string, number>()
let currentProfile: ProfileDto = profiles[0]!
const userDto = (): UserDto => ({ id: currentProfile.id, username: currentProfile.username, displayName: currentProfile.displayName, localAccess: !remote() })
let logged = localStorage.getItem('mock-session') === '1'
let setupDone = localStorage.getItem('mock-setup') !== '0'
const uuid = () => crypto.randomUUID()
const forbidden = () => HttpResponse.json({ status: 403, title: 'Forbidden', detail: 'Disponível só no próprio computador' }, { status: 403 })

let scanStartedAt = 0
let scanRootId: number | null = null
function scanStatus(): ScanStatusDto {
  const running = Date.now() - scanStartedAt < 3000
  const n = Math.min(12, Math.floor((Date.now() - scanStartedAt) / 250))
  return {
    state: running ? 'running' : 'idle',
    rootId: running ? scanRootId : null,
    startedAt: scanStartedAt ? new Date(scanStartedAt).toISOString() : null,
    finishedAt: running || !scanStartedAt ? null : new Date(scanStartedAt + 3000).toISOString(),
    filesSeen: scanStartedAt ? (running ? n : 12) : 0,
    filesProcessed: scanStartedAt ? (running ? n : 12) : 0,
    filesSkipped: 0,
    filesRemoved: 0,
    errors: 0,
    lastError: null,
  }
}
const startScan = (rootId: number | null) => {
  scanStartedAt = Date.now()
  scanRootId = rootId
}

const artists: ArtistRef[] = [
  { id: 7, name: 'Djavan' },
  { id: 8, name: 'Marisa Monte' },
]
const albums: (AlbumRef & { artist: ArtistRef; year: number })[] = [
  { id: 12, title: 'Luz', artist: artists[0]!, year: 1982 },
  { id: 13, title: 'Mais', artist: artists[1]!, year: 1991 },
]
/** trackKey de mock: 40 hex determinísticos (não é o SHA-1 real). */
const keyOf = (n: number) => n.toString(16).padStart(40, 'a')
const titles = ['Açaí', 'Correnteza', 'Fato Consumado', 'Ainda é Cedo', 'Beija Flor', 'Segue o Seco', 'Oceano', 'Flor de Lis', 'Velha Infância', 'Água de Beber', 'Eu Sei', 'Dona Cila']
const genresOf = ['MPB', 'MPB', 'Samba']
const tracks: TrackDto[] = titles.map((title, i) => {
  const album = albums[i % 2]!
  const lossless = i % 2 === 0
  return {
    id: 301 + i,
    trackKey: keyOf(301 + i),
    title,
    artist: album.artist,
    album: { id: album.id, title: album.title },
    trackNo: Math.floor(i / 2) + 1,
    discNo: 1,
    durationMs: 20_000 + i * 3000, // curtas, para testar o fim da faixa
    genre: genresOf[i % 3]!,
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
const trackByKey = (key: string) => tracks.find((t) => t.trackKey === key)

/** Cópia (título/artista) de uma faixa que não existe neste aparelho. */
const ghostKey = keyOf(9001)
const ghost = { trackKey: ghostKey, title: 'Samba de Verão', artistName: 'Marcos Valle', albumTitle: 'Samba 68', durationMs: 150_000 }

function resolve(key: string, snap: { title: string; artistName: string; albumTitle: string | null; durationMs: number | null }): ResolvedTrack {
  const track = trackByKey(key) ?? null
  return { trackKey: key, title: snap.title, artistName: snap.artistName, albumTitle: snap.albumTitle, durationMs: snap.durationMs, available: !!track, track }
}
const snapOf = (t: TrackDto) => ({ title: t.title, artistName: t.artist.name, albumTitle: t.album.title, durationMs: t.durationMs })

type MockFav = { id: string; addedAt: string; key: string; snap: ReturnType<typeof snapOf> }
const favs: MockFav[] = [{ id: uuid(), addedAt: new Date().toISOString(), key: ghostKey, snap: ghost }]
const markFavorites = () => tracks.forEach((t) => (t.favorite = favs.some((f) => f.key === t.trackKey)))
markFavorites()

/** `mock-history=0` simula um perfil novo, sem nada ouvido. */
const recent: RecentPlayDto[] = localStorage.getItem('mock-history') === '0' ? [] : [
  { ...resolve(ghostKey, ghost), playedAt: new Date(Date.now() - 3600_000).toISOString(), source: 'playlist' },
]

const unauthorized = () => HttpResponse.json({ status: 401, title: 'Unauthorized' }, { status: 401 })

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

// ---- Playlists (itens por itemId, position fracionária só no servidor) ----
type MockItem = { id: string; key: string; snap: ReturnType<typeof snapOf> }
type MockPlaylist = { id: string; name: string; createdAt: string; updatedAt: string; items: MockItem[] }
const playlists: MockPlaylist[] = []
const stamp = () => new Date().toISOString()
const positionOf = (i: number) => `a${i.toString().padStart(4, '0')}`
const itemDto = (it: MockItem, i: number): PlaylistItemDto => ({ id: it.id, position: positionOf(i), ...resolve(it.key, it.snap) })
const playlistSummary = (p: MockPlaylist): PlaylistSummaryDto => {
  const avail = p.items.flatMap((it) => { const t = trackByKey(it.key); return t ? [t] : [] })
  return {
    id: p.id, name: p.name, createdAt: p.createdAt, updatedAt: p.updatedAt,
    trackCount: p.items.length, availableCount: avail.length,
    durationMs: p.items.reduce((n, it) => n + (it.snap.durationMs ?? 0), 0),
    coverUrls: [...new Set(avail.map((t) => t.coverUrl!))].slice(0, 4),
  }
}
const playlistDetail = (p: MockPlaylist): PlaylistDetailDto => ({ ...playlistSummary(p), items: p.items.map(itemDto) })
{
  const t0 = stamp()
  playlists.push({
    id: uuid(), name: 'Domingo', createdAt: t0, updatedAt: t0,
    items: [
      { id: uuid(), key: tracks[0]!.trackKey, snap: snapOf(tracks[0]!) },
      { id: uuid(), key: ghostKey, snap: ghost },
      { id: uuid(), key: tracks[1]!.trackKey, snap: snapOf(tracks[1]!) },
    ],
  })
}

const notFound = () => HttpResponse.json({ status: 404, title: 'Not Found' }, { status: 404 })
type Ctx = { request: Request; params: Record<string, string | readonly string[] | undefined> }
const guard = (fn: (c: Ctx) => Response | Promise<Response>) => (c: Ctx) => (logged ? fn(c) : unauthorized())
/** Rotas só locais (§1.1): 403 antes do 401. */
const localGuard = (fn: (c: Ctx) => Response | Promise<Response>) => (c: Ctx) => (remote() ? forbidden() : logged ? fn(c) : unauthorized())
const localOpen = (fn: (c: Ctx) => Response | Promise<Response>) => (c: Ctx) => (remote() ? forbidden() : fn(c))
const noContent = () => new HttpResponse(null, { status: 204 })
const badRequest = (detail?: string, errors?: Record<string, string>) => HttpResponse.json({ status: 400, title: 'Bad Request', detail, errors }, { status: 400 })
const conflict = (detail: string) => HttpResponse.json({ status: 409, title: 'Conflict', detail }, { status: 409 })
const findPlaylist = (params: Ctx['params']) => playlists.find((x) => x.id === String(params.id))
const isKey = (k: string) => /^[0-9a-f]{40}$/.test(k)

// ---- Configurações ----
const roots: RootDto[] = [
  { id: 1, path: 'D:\\Musicas', label: 'Músicas do HD', enabled: true, status: 'online', lastScanAt: new Date(Date.now() - 86_400_000).toISOString(), trackCount: tracks.length },
  { id: 2, path: 'E:\\Backup\\Musicas', label: 'Backup', enabled: true, status: 'offline', lastScanAt: null, trackCount: 0 },
]
let nextRoot = 3
let system: SystemSettingsDto = { autostart: false, port: 8090, version: '2.0.0-mock', dataDir: 'C:\\mock\\Watersong', restartRequired: false }
const pickable = ['F:\\Novas', 'G:\\Discos']
let pickN = 0
const sync: SyncStatusDto = { state: 'disabled', hubUrl: null, connected: false, deviceId: null, lastSyncAt: null, pending: 0, lastError: null, nextAttemptAt: null }
const nested = (a: string, b: string) => {
  const n = (x: string) => x.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
  return n(a) === n(b) || n(a).startsWith(n(b) + '\\') || n(b).startsWith(n(a) + '\\')
}
function validateRoot(path: string | undefined): Response | null {
  if (!path || !/^[a-zA-Z]:[\\/]/.test(path)) return badRequest('Informe o caminho completo da pasta.')
  if (roots.some((r) => nested(r.path, path))) return conflict('Essa pasta já está cadastrada ou está dentro/ao redor de outra.')
  return null
}

const settingsHandlers = [
  http.get('/api/settings/roots', localGuard(() => HttpResponse.json(roots))),
  http.post('/api/settings/roots/pick', localOpen(() => {
    if (setupDone && !logged) return unauthorized()
    const path = pickable[pickN++]
    return path ? HttpResponse.json({ path }) : new HttpResponse(null, { status: 204 }) // acabou: "cancelou"
  })),
  http.post('/api/settings/roots', localGuard(async ({ request }) => {
    const body = (await request.json()) as { path?: string; label?: string | null }
    const bad = validateRoot(body.path)
    if (bad) return bad
    const path = body.path!
    const root: RootDto = { id: nextRoot++, path, label: body.label || path.split(/[\\/]/).filter(Boolean).pop()!, enabled: true, status: 'online', lastScanAt: null, trackCount: 0 }
    roots.push(root)
    startScan(root.id)
    return HttpResponse.json(root, { status: 201, headers: { Location: `/api/settings/roots/${root.id}` } })
  })),
  http.delete('/api/settings/roots/:id', localGuard(({ params }) => {
    const i = roots.findIndex((r) => r.id === Number(params.id))
    if (i < 0) return notFound()
    if (Date.now() - scanStartedAt < 3000 && scanRootId === roots[i]!.id) return conflict('Essa pasta está sendo lida agora.')
    roots.splice(i, 1)
    return noContent()
  })),
  http.post('/api/settings/roots/:id/scan', localGuard(({ params }) => {
    const r = roots.find((x) => x.id === Number(params.id))
    if (!r) return notFound()
    startScan(r.id)
    return HttpResponse.json(scanStatus(), { status: 202 })
  })),
  http.get('/api/settings/system', localGuard(() => HttpResponse.json(system))),
  http.patch('/api/settings/system', localGuard(async ({ request }) => {
    const body = (await request.json()) as { autostart?: boolean; port?: number }
    if (body.port !== undefined && (!Number.isInteger(body.port) || body.port < 1024 || body.port > 65535)) return badRequest('Porta fora da faixa', { port: 'use 1024–65535' })
    system = { ...system, ...(body.autostart !== undefined && { autostart: body.autostart }), ...(body.port !== undefined && body.port !== system.port && { port: body.port, restartRequired: true }) }
    return HttpResponse.json(system)
  })),
  http.post('/api/settings/import/mvp', localGuard(async ({ request }) => {
    const body = (await request.json()) as { format?: string; version?: number }
    if (body.format !== 'watersong-mvp-export' || body.version !== 1) return badRequest('Formato inválido')
    return HttpResponse.json({ imported: { favorites: 12, playlists: 2, playlistItems: 30, plays: 140 }, skippedUsers: [] })
  })),
  http.put('/api/settings/profiles/:id/pin', localGuard(async ({ request, params }) => {
    const p = profiles.find((x) => x.id === params.id)
    if (!p) return notFound()
    const { pin } = (await request.json()) as { pin: string | null }
    if (pin != null && !/^\d{4}$/.test(pin)) return badRequest('PIN deve ter 4 dígitos')
    if (pin == null) pins.delete(p.id)
    else pins.set(p.id, pin)
    p.hasPin = pin != null
    pinFails.delete(p.id)
    return noContent()
  })),
  http.get('/api/sync/status', guard(() => HttpResponse.json(sync))),
  http.get('/api/setup/state', localOpen(() => HttpResponse.json({ completed: setupDone, hasRoots: roots.length > 0, hasProfiles: true }))),
  http.post('/api/setup', localOpen(async ({ request }) => {
    if (setupDone) return conflict('A configuração inicial já foi feita.')
    const body = (await request.json()) as SetupRequest
    const errors: Record<string, string> = {}
    body.profiles.forEach((p, i) => {
      if (!/^[a-z0-9._-]{3,32}$/.test(p.username)) errors[`profiles[${i}].username`] = 'usuário inválido'
      if (p.pin != null && !/^\d{4}$/.test(p.pin)) errors[`profiles[${i}].pin`] = 'PIN deve ter 4 dígitos'
    })
    body.roots.forEach((r, i) => { if (!/^[a-zA-Z]:[\\/]/.test(r.path)) errors[`roots[${i}].path`] = 'caminho inválido' })
    if (Object.keys(errors).length) return badRequest('Dados inválidos', errors)
    roots.length = 0
    body.roots.forEach((r) => roots.push({ id: nextRoot++, path: r.path, label: r.label ?? r.path.split(/[\\/]/).filter(Boolean).pop()!, enabled: true, status: 'online', lastScanAt: null, trackCount: 0 }))
    profiles.length = 0
    pins.clear()
    body.profiles.forEach((p) => {
      const id = uuid()
      profiles.push({ id, username: p.username, displayName: p.displayName, hasPin: !!p.pin })
      if (p.pin) pins.set(id, p.pin)
    })
    currentProfile = profiles[0]!
    setupDone = true
    localStorage.setItem('mock-setup', '1')
    logged = true
    localStorage.setItem('mock-session', '1')
    startScan(null)
    return HttpResponse.json({ user: userDto(), scan: scanStatus() }, { status: 202 })
  })),
]

const catalogHandlers = [
  http.get('/api/library/scan/status', guard(() => HttpResponse.json(scanStatus()))),
  http.post('/api/library/scan', guard(() => { startScan(null); return HttpResponse.json(scanStatus(), { status: 202 }) })),
  http.get('/api/discover/home', guard(() => {
    if (albums.length === 0 || localStorage.getItem('mock-library') === 'empty') {
      return HttpResponse.json({ date: new Date().toISOString().slice(0, 10), featured: null, genres: [], decades: [], rediscover: [] })
    }
    const sum = albums.map((a) => albumSummary(a.id))
    const genres = [...new Set(tracks.map((t) => t.genre!))].map((name) => {
      const ts = tracks.filter((t) => t.genre === name)
      return { name, trackCount: ts.length, albums: [...new Set(ts.map((t) => t.album.id))].map((id) => albumSummary(id)) }
    })
    const decades = localStorage.getItem('mock-nodecades') === '1' ? [] : [...new Set(tracks.map((t) => Math.floor(t.year! / 10) * 10))].sort().map((decade) => {
      const ts = tracks.filter((t) => Math.floor(t.year! / 10) * 10 === decade)
      return { decade, trackCount: ts.length, albums: [...new Set(ts.map((t) => t.album.id))].map((id) => albumSummary(id)) }
    })
    return HttpResponse.json({ date: new Date().toISOString().slice(0, 10), featured: sum[0], genres, decades, rediscover: [...sum].reverse() })
  })),
  http.post('/api/radio/next', guard(async ({ request }) => {
    const b = (await request.json()) as { seedTrackKeys: string[]; excludeTrackKeys: string[]; genre: string | null; decade: number | null; limit: number }
    ;(globalThis as { __radio?: unknown[] }).__radio = [...((globalThis as { __radio?: unknown[] }).__radio ?? []), b]
    if (localStorage.getItem('mock-radio-fail') === '1') return HttpResponse.json({ status: 500 }, { status: 500 })
    const bad = b.seedTrackKeys.length > 5 || b.excludeTrackKeys.length > 500 || b.limit < 1 || b.limit > 50 || (b.decade != null && b.decade % 10 !== 0)
    if (bad) return HttpResponse.json({ status: 400, title: 'Bad Request' }, { status: 400 })
    const ex = new Set(b.excludeTrackKeys)
    const pool = tracks.filter((t) => !ex.has(t.trackKey) && (!b.genre || t.genre === b.genre) && (b.decade == null || Math.floor(t.year! / 10) * 10 === b.decade))
    const shuffled = [...pool].sort(() => Math.random() - 0.5)
    return HttpResponse.json(shuffled.slice(0, b.limit))
  })),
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
  http.get('/api/favorites', guard(() => HttpResponse.json([...favs].reverse().map((f): FavoriteDto => ({ id: f.id, addedAt: f.addedAt, ...resolve(f.key, f.snap) }))))),
  http.put('/api/favorites/:key', guard(({ params }) => {
    const key = String(params.key)
    if (!isKey(key)) return badRequest('trackKey inválida')
    const t = trackByKey(key)
    if (!t) return notFound()
    if (!favs.some((f) => f.key === key)) favs.push({ id: uuid(), addedAt: stamp(), key, snap: snapOf(t) })
    markFavorites()
    return noContent()
  })),
  http.delete('/api/favorites/:key', guard(({ params }) => {
    const key = String(params.key)
    if (!isKey(key)) return badRequest('trackKey inválida')
    const i = favs.findIndex((f) => f.key === key)
    if (i >= 0) favs.splice(i, 1)
    markFavorites()
    return noContent()
  })),
  http.get('/api/playlists', guard(() => HttpResponse.json([...playlists].reverse().map(playlistSummary)))),
  http.post('/api/playlists', guard(async ({ request }) => {
    const name = ((await request.json()) as { name?: string }).name?.trim() ?? ''
    if (!name || name.length > 100) return badRequest()
    const p: MockPlaylist = { id: uuid(), name, createdAt: stamp(), updatedAt: stamp(), items: [] }
    playlists.push(p)
    return HttpResponse.json(playlistSummary(p), { status: 201 })
  })),
  http.get('/api/playlists/:id', guard(({ params }) => { const p = findPlaylist(params); return p ? HttpResponse.json(playlistDetail(p)) : notFound() })),
  http.patch('/api/playlists/:id', guard(async ({ request, params }) => {
    const p = findPlaylist(params); if (!p) return notFound()
    const name = ((await request.json()) as { name?: string }).name?.trim() ?? ''
    if (!name || name.length > 100) return badRequest()
    p.name = name
    p.updatedAt = stamp()
    return HttpResponse.json(playlistSummary(p))
  })),
  http.delete('/api/playlists/:id', guard(({ params }) => { const p = findPlaylist(params); if (!p) return notFound(); playlists.splice(playlists.indexOf(p), 1); return noContent() })),
  http.post('/api/playlists/:id/items', guard(async ({ request, params }) => {
    const p = findPlaylist(params); if (!p) return notFound()
    const ids = ((await request.json()) as { trackIds?: number[] }).trackIds ?? []
    if (!ids.length) return badRequest()
    const found = ids.map((i) => tracks.find((t) => t.id === i))
    if (found.some((t) => !t)) return notFound()
    found.forEach((t) => p.items.push({ id: uuid(), key: t!.trackKey, snap: snapOf(t!) }))
    return HttpResponse.json(playlistDetail(p))
  })),
  http.patch('/api/playlists/:id/items/:itemId', guard(async ({ request, params }) => {
    const p = findPlaylist(params); if (!p) return notFound()
    const from = p.items.findIndex((x) => x.id === params.itemId)
    if (from < 0) return notFound()
    const { afterItemId, beforeItemId } = (await request.json()) as { afterItemId: string | null; beforeItemId: string | null }
    const [item] = p.items.splice(from, 1)
    const a = afterItemId ? p.items.findIndex((x) => x.id === afterItemId) : -1
    const b = beforeItemId ? p.items.findIndex((x) => x.id === beforeItemId) : p.items.length
    if ((afterItemId && a < 0) || (beforeItemId && b < 0) || b !== a + 1) { p.items.splice(from, 0, item!); return badRequest('Vizinhos não são consecutivos') }
    p.items.splice(a + 1, 0, item!)
    return HttpResponse.json(playlistDetail(p))
  })),
  http.delete('/api/playlists/:id/items/:itemId', guard(({ params }) => {
    const p = findPlaylist(params); if (!p) return notFound()
    const i = p.items.findIndex((x) => x.id === params.itemId)
    if (i < 0) return notFound()
    p.items.splice(i, 1)
    return noContent()
  })),
]

export const handlers = [
  http.get('/api/auth/profiles', () => HttpResponse.json(profiles)),
  http.post('/api/auth/select', async ({ request }) => {
    const { userId, pin } = (await request.json()) as { userId?: string; pin?: string }
    const p = profiles.find((x) => x.id === userId)
    if (!p) return notFound()
    if (remote() && pins.has(p.id)) {
      if ((pinFails.get(p.id) ?? 0) >= 5) return HttpResponse.json({ status: 429, title: 'Too Many Requests', detail: 'Muitas tentativas' }, { status: 429, headers: { 'Retry-After': '300' } })
      if (pin !== pins.get(p.id)) {
        pinFails.set(p.id, (pinFails.get(p.id) ?? 0) + 1)
        return HttpResponse.json({ status: 401, title: 'Unauthorized', detail: 'PIN incorreto' }, { status: 401 })
      }
      pinFails.delete(p.id)
    }
    currentProfile = p
    logged = true
    localStorage.setItem('mock-session', '1')
    return HttpResponse.json(userDto())
  }),
  http.post('/api/auth/logout', () => {
    logged = false
    localStorage.removeItem('mock-session')
    return new HttpResponse(null, { status: 204 })
  }),
  http.get('/api/me', () => (logged ? HttpResponse.json(userDto()) : unauthorized())),
  http.get('/api/tracks', () => (logged ? HttpResponse.json(page(tracks)) : unauthorized())),
  http.get('/api/plays/recent', () => (logged ? HttpResponse.json(recent) : unauthorized())),
  http.post('/api/plays', async ({ request }) => {
    if (!logged) return unauthorized()
    const body = (await request.json()) as { trackId: number; source: RecentPlayDto['source'] }
    const track = tracks.find((t) => t.id === body.trackId)
    if (!track) return HttpResponse.json({ status: 404 }, { status: 404 })
    const at = recent.findIndex((r) => r.trackKey === track.trackKey)
    if (at >= 0) recent.splice(at, 1)
    recent.unshift({ ...resolve(track.trackKey, snapOf(track)), playedAt: stamp(), source: body.source })
    return HttpResponse.json({ id: uuid() }, { status: 201 })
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
  ...settingsHandlers,
  ...catalogHandlers,
]
