import { renameSync, existsSync } from 'node:fs';
import http from 'node:http';
import { expect, request, type APIRequestContext, type APIResponse } from '@playwright/test';
import { env, manifest, type ManifestTrack, type RootKey } from './env';

export type Track = {
  id: number; trackKey: string; title: string; artist: { id: number; name: string }; album: { id: number; title: string };
  trackNo: number | null; discNo: number | null; durationMs: number; genre: string | null; year: number | null;
  format: string; bitrate: number | null; sampleRate: number | null; bitDepth: number | null;
  coverUrl: string | null; streamUrl: string; favorite: boolean;
};
export type Page<T> = { items: T[]; page: number; size: number; total: number };
export type ScanStatus = {
  state: 'idle' | 'running' | 'failed'; rootId: number | null; startedAt: string | null; finishedAt: string | null;
  filesSeen: number; filesProcessed: number; filesSkipped: number; filesRemoved: number; errors: number; lastError: string | null;
};
export type Root = { id: number; path: string; label: string; enabled: boolean; status: 'online' | 'offline'; lastScanAt: string | null; trackCount: number };
export type Snapshot = { trackKey: string; title: string; artistName: string; albumTitle: string | null; durationMs: number | null };
export type Resolved = Snapshot & { available: boolean; track: Track | null };
export type Favorite = Resolved & { id: string; addedAt: string };
export type PlaylistItem = Resolved & { id: string; position: string };
export type Playlist = {
  id: string; name: string; createdAt: string; updatedAt: string; trackCount: number; availableCount: number;
  durationMs: number; coverUrls: string[]; items?: PlaylistItem[];
};

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const HEX40 = /^[0-9a-f]{40}$/;

/** Cabeçalhos que o tailscale serve / um proxy colocam (contrato §1.1). */
export const REMOTE = { 'Tailscale-User-Login': 'francisco@example.com' } as const;

/** Contexto HTTP sem sessão. `headers` vão em todas as requisições (ex.: REMOTE). */
export async function anon(headers?: Record<string, string>): Promise<APIRequestContext> {
  return request.newContext({ baseURL: env.apiUrl, extraHTTPHeaders: headers });
}

export type Profile = { id: string; username: string; displayName: string; hasPin: boolean };

/** GET /api/auth/profiles (aberto, local e remoto). */
export async function listProfiles(headers?: Record<string, string>): Promise<Profile[]> {
  const ctx = await anon(headers);
  const res = await ctx.get('/api/auth/profiles');
  expect(res.status(), `GET /api/auth/profiles: ${await res.text()}`).toBe(200);
  const list = await res.json();
  await ctx.dispose();
  return list;
}

/** id (UUID) do perfil de teste 0 ou 1. */
export async function profileId(index: 0 | 1): Promise<string> {
  const p = (await listProfiles()).find((x) => x.username === env.users[index].username);
  if (!p) throw new Error(`perfil ${env.users[index].username} não existe; rode qa-env up`);
  return p.id;
}

/** Cabeçalhos tornam a requisição remota (§1.1)? Mesma regra do guarda, simplificada para os testes. */
export const isRemote = (headers?: Record<string, string>) => Object.keys(headers ?? {}).some((k) =>
  /^(x-forwarded-(for|host|proto|port)|x-real-ip|via|forwarded|tailscale-.*)$/i.test(k)
  || (/^host$/i.test(k) && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(headers![k])));

/**
 * Contexto HTTP com sessão do perfil 0 ou 1, pelo seletor (POST /api/auth/select; o login por senha saiu).
 * No acesso remoto manda o PIN do perfil (se tiver); no local não manda nada (o PC nunca pede PIN).
 */
export async function loginAs(index: 0 | 1, headers?: Record<string, string>): Promise<APIRequestContext> {
  const userId = await profileId(index);
  const ctx = await anon(headers);
  const u = env.users[index];
  const data = isRemote(headers) && u.pin ? { userId, pin: u.pin } : { userId };
  const res = await ctx.post('/api/auth/select', { data });
  expect(res.status(), `select de ${u.username}: ${await res.text()}`).toBe(200);
  return ctx;
}

/** Igual a loginAs, mas simulando o celular pelo Tailscale (todas as requisições levam REMOTE; PIN se o perfil tiver). */
export const loginRemote = (index: 0 | 1) => loginAs(index, REMOTE);

/** PUT /api/settings/profiles/{id}/pin com uma sessão local. Também zera o bloqueio de PIN do perfil. */
export async function setPin(ctx: APIRequestContext, userId: string, pin: string | null) {
  const res = await ctx.put(`/api/settings/profiles/${userId}/pin`, { data: { pin } });
  expect(res.status(), `PUT pin: ${await res.text()}`).toBe(204);
}

/** Confere o formato ProblemDetail (RFC 9457) do contrato. */
export async function expectProblem(res: APIResponse, status: number) {
  expect(res.status(), `${res.url()} → ${await res.text()}`).toBe(status);
  expect(res.headers()['content-type'] ?? '', 'Content-Type do erro').toMatch(/application\/(problem\+)?json/);
  const body = await res.json();
  expect(body).toMatchObject({ status, title: expect.any(String) });
  expect.soft(body, 'ProblemDetail sem "type" (contrato §1)').toHaveProperty('type');
  expect.soft(body, 'ProblemDetail sem "instance" (contrato §1)').toHaveProperty('instance');
  return body;
}

/**
 * Requisição HTTP crua (node:http), para controlar o cabeçalho Host, que o APIRequestContext não deixa trocar.
 */
export function raw(method: string, path: string, headers: Record<string, string> = {}, body?: unknown, cookie?: string)
  : Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string; json: () => any }> {
  const url = new URL(env.apiUrl);
  const data = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: url.hostname, port: url.port, method, path,
      headers: {
        Host: `localhost:${url.port}`, Accept: 'application/json',
        ...(data ? { 'Content-Type': 'application/json', 'Content-Length': String(data.length) } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({ status: res.statusCode ?? 0, headers: res.headers, body: text, json: () => JSON.parse(text) });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

/** Cookie de sessão "SESSION=..." de um contexto logado, para usar em raw(). */
export async function cookieOf(ctx: APIRequestContext): Promise<string> {
  const c = (await ctx.storageState()).cookies.find((x) => x.name === 'SESSION');
  if (!c) throw new Error('contexto sem cookie SESSION');
  return `SESSION=${c.value}`;
}

export async function scanStatus(ctx: APIRequestContext): Promise<ScanStatus> {
  const res = await ctx.get('/api/library/scan/status');
  expect(res.status()).toBe(200);
  return res.json();
}

export async function waitIdle(ctx: APIRequestContext, timeoutMs = 60_000): Promise<ScanStatus> {
  const end = Date.now() + timeoutMs;
  let s = await scanStatus(ctx);
  while (s.state === 'running') {
    if (Date.now() > end) throw new Error(`scan não terminou em ${timeoutMs} ms: ${JSON.stringify(s)}`);
    await new Promise((r) => setTimeout(r, 300));
    s = await scanStatus(ctx);
  }
  return s;
}

/** Dispara o scan (todas as pastas) e espera terminar (state != running). */
export async function scanAndWait(ctx: APIRequestContext, timeoutMs = 60_000): Promise<ScanStatus> {
  const res = await ctx.post('/api/library/scan');
  expect(res.status(), await res.text()).toBe(202);
  return waitIdle(ctx, timeoutMs);
}

/** Garante a biblioteca carregada (scan só se ainda não há todas as faixas). */
export async function ensureScanned(ctx: APIRequestContext, expected = manifest.tracks.length) {
  const res = await ctx.get('/api/tracks?size=1');
  expect(res.status()).toBe(200);
  if ((await res.json()).total < expected) await scanAndWait(ctx);
}

export async function allTracks(ctx: APIRequestContext): Promise<Track[]> {
  const res = await ctx.get('/api/tracks?size=200');
  expect(res.status()).toBe(200);
  return (await res.json()).items;
}

/**
 * Faixa pelo título. Com duas pastas, "Correnteza" e "Onda Longa" existem nas duas:
 * passe `album` (ou `format`) para escolher.
 */
export async function trackByTitle(ctx: APIRequestContext, title: string, where: { album?: string; format?: string } = {}): Promise<Track> {
  const list = (await allTracks(ctx)).filter((x) => x.title === title
    && (!where.album || x.album.title === where.album) && (!where.format || x.format === where.format));
  if (!list.length) throw new Error(`faixa "${title}" ${JSON.stringify(where)} não encontrada em /api/tracks`);
  if (list.length > 1) throw new Error(`faixa "${title}" ambígua (${list.length}); passe album ou format`);
  return list[0];
}

/** Faixa do catálogo que corresponde a uma faixa do manifest (título + álbum). */
export async function trackOf(ctx: APIRequestContext, t: ManifestTrack): Promise<Track> {
  return trackByTitle(ctx, t.title, { album: t.album });
}

// ---- pastas (Configurações, só local) ----

export async function roots(ctx: APIRequestContext): Promise<Root[]> {
  const res = await ctx.get('/api/settings/roots');
  expect(res.status(), await res.text()).toBe(200);
  return res.json();
}

export async function rootOf(ctx: APIRequestContext, key: RootKey): Promise<Root> {
  const want = env.roots[key].replaceAll('\\', '/').toLowerCase();
  const r = (await roots(ctx)).find((x) => x.path.replaceAll('\\', '/').toLowerCase().replace(/\/$/, '') === want);
  if (!r) throw new Error(`pasta ${key} (${env.roots[key]}) não cadastrada; rode qa-env up`);
  return r;
}

/** Cadastra a pasta (se faltar) e espera o scan. */
export async function ensureRoot(ctx: APIRequestContext, key: RootKey) {
  const list = await roots(ctx);
  const want = env.roots[key].replaceAll('\\', '/').toLowerCase();
  if (list.some((x) => x.path.replaceAll('\\', '/').toLowerCase().replace(/\/$/, '') === want)) return;
  await waitIdle(ctx);
  const res = await ctx.post('/api/settings/roots', { data: { path: env.roots[key], label: key === 'pc' ? 'PC' : 'HD externo' } });
  expect(res.status(), await res.text()).toBe(201);
  await waitIdle(ctx);
}

/** "Desconecta o HD": renomeia a pasta de trabalho (só dentro de tests/.work). Devolve a função que reconecta. */
export function disconnect(key: RootKey): () => void {
  const path = env.roots[key];
  const away = `${path}.desconectado`;
  if (!existsSync(path)) throw new Error(`pasta ${path} não existe (já desconectada?)`);
  renameSync(path, away);
  let done = false;
  return () => { if (!done && existsSync(away)) { renameSync(away, path); done = true; } };
}

/** O contrato verifica online/offline no máximo a cada 30 s por pasta; espera até ver o status pedido. */
export async function waitRootStatus(ctx: APIRequestContext, key: RootKey, status: 'online' | 'offline', timeoutMs = 45_000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    await ctx.get('/api/tracks?size=1'); // "antes de servir o catálogo" o app reconfere a pasta
    const r = await rootOf(ctx, key);
    if (r.status === status) return r;
    if (Date.now() > end) throw new Error(`pasta ${key} continua ${r.status} depois de ${timeoutMs} ms`);
    await new Promise((res) => setTimeout(res, 1000));
  }
}
