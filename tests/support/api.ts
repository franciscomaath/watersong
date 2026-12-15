import { expect, request, type APIRequestContext, type APIResponse } from '@playwright/test';
import { env, manifest } from './env';

export type Track = {
  id: number; title: string; artist: { id: number; name: string }; album: { id: number; title: string };
  trackNo: number | null; discNo: number | null; durationMs: number; genre: string | null; year: number | null;
  format: string; bitrate: number | null; sampleRate: number | null; bitDepth: number | null;
  coverUrl: string | null; streamUrl: string; favorite: boolean;
};
export type Page<T> = { items: T[]; page: number; size: number; total: number };
export type ScanStatus = {
  state: 'idle' | 'running' | 'failed'; startedAt: string | null; finishedAt: string | null;
  filesSeen: number; filesProcessed: number; filesSkipped: number; errors: number; lastError: string | null;
};

/** Contexto HTTP sem sessão. */
export async function anon(): Promise<APIRequestContext> {
  return request.newContext({ baseURL: env.apiUrl });
}

/** Contexto HTTP logado como o usuário 0 ou 1 (o cookie fica no contexto). */
export async function loginAs(index: 0 | 1): Promise<APIRequestContext> {
  const ctx = await anon();
  const u = env.users[index];
  const res = await ctx.post('/api/auth/login', { data: { username: u.username, password: u.password } });
  expect(res.status(), `login de ${u.username}: ${await res.text()}`).toBe(200);
  return ctx;
}

/** Confere o formato ProblemDetail (RFC 9457) do contrato. */
export async function expectProblem(res: APIResponse, status: number) {
  expect(res.status(), `${res.url()} → ${await res.text()}`).toBe(status);
  expect(res.headers()['content-type'] ?? '', 'Content-Type do erro').toMatch(/application\/(problem\+)?json/);
  const body = await res.json();
  expect(body).toMatchObject({ status, title: expect.any(String) });
  // soft: a falta de type/instance é registrada sem esconder as outras verificações do teste.
  expect.soft(body, 'ProblemDetail sem "type" (contrato §1)').toHaveProperty('type');
  expect.soft(body, 'ProblemDetail sem "instance" (contrato §1)').toHaveProperty('instance');
  return body;
}

export async function scanStatus(ctx: APIRequestContext): Promise<ScanStatus> {
  const res = await ctx.get('/api/library/scan/status');
  expect(res.status()).toBe(200);
  return res.json();
}

/** Dispara o scan e espera terminar (state != running). */
export async function scanAndWait(ctx: APIRequestContext, timeoutMs = 60_000): Promise<ScanStatus> {
  const res = await ctx.post('/api/library/scan');
  expect(res.status(), await res.text()).toBe(202);
  const end = Date.now() + timeoutMs;
  let s: ScanStatus = await res.json();
  while (s.state === 'running') {
    if (Date.now() > end) throw new Error(`scan não terminou em ${timeoutMs} ms: ${JSON.stringify(s)}`);
    await new Promise((r) => setTimeout(r, 300));
    s = await scanStatus(ctx);
  }
  return s;
}

/** Garante a biblioteca carregada (scan só se ainda não há faixas). */
export async function ensureScanned(ctx: APIRequestContext) {
  const res = await ctx.get('/api/tracks?size=1');
  expect(res.status()).toBe(200);
  if ((await res.json()).total < manifest.tracks.length) await scanAndWait(ctx);
}

export async function allTracks(ctx: APIRequestContext): Promise<Track[]> {
  const res = await ctx.get('/api/tracks?size=200');
  expect(res.status()).toBe(200);
  return (await res.json()).items;
}

export async function trackByTitle(ctx: APIRequestContext, title: string): Promise<Track> {
  const t = (await allTracks(ctx)).find((x) => x.title === title);
  if (!t) throw new Error(`faixa "${title}" não encontrada em /api/tracks`);
  return t;
}
