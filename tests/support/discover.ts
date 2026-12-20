// Etapa 1.5 (contrato §3.10): uma API extra só com a biblioteca do "Descobrir" (fixtures/library-discover,
// 170 faixas de 2 s) e dois perfis novos, sem nenhum play. Não mexe no ambiente principal do qa-env (8081/5174).
// Para o e2e, a tela vem da própria API quando o qa-env subiu com --packaged; senão, de um Vite extra
// apontado para ela (VITE_API_PROXY).
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, openSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, request, type APIRequestContext } from '@playwright/test';
import { isRemote, type Track } from './api';
import { TESTS_DIR } from './env';
import { startFreshInstance, type Instance } from './instance';

export type DiscoverAlbum = { title: string; artist: string; genre: string; year: number; cover: 'folder' | null; dir: string; trackCount: number; format: string };
export type DiscoverTrack = { relPath: string; title: string; artist: string; album: string; genre: string; year: number; trackNo: number; format: string; nominalDurationMs: number };
export const discoverManifest: { albums: DiscoverAlbum[]; tracks: DiscoverTrack[] } =
  JSON.parse(readFileSync(join(TESTS_DIR, 'fixtures', 'expected-discover.json'), 'utf8'));
export const DISCOVER_ROOT = join(TESTS_DIR, 'fixtures', 'library-discover');

/** Perfis das instâncias do Descobrir (nenhum com PIN: o acesso remoto entra direto). */
export const DISCOVER_USERS = [
  { username: 'qa_desc_ana', displayName: 'Ana Descobre' },
  { username: 'qa_desc_bia', displayName: 'Bia Descobre' },
] as const;

/** Regra do contrato (§3.10) reescrita aqui como oráculo: gênero dividido em ; e , (não em /, desde 0411098), sem caixa nem acento. */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export const genreKeys = (g: string | null) => [...new Set((g ?? '').split(/[;,]/).map((p) => p.trim())
  .filter((p) => p && !/^[\d\s()[\]]*$/.test(p)).map(fold))];
export const decadeOf = (year: number | null, now = new Date()) =>
  year != null && year >= 1900 && year <= now.getFullYear() + 1 ? Math.floor(year / 10) * 10 : null;

export type AlbumSummary = { id: number; title: string; artist: { id: number; name: string }; year: number | null; trackCount: number; durationMs: number; coverUrl: string | null };
export type Home = {
  date: string; featured: AlbumSummary | null;
  genres: { name: string; trackCount: number; albums: AlbumSummary[] }[];
  decades: { decade: number; trackCount: number; albums: AlbumSummary[] }[];
  rediscover: AlbumSummary[];
};

export type DiscoverApi = Instance & {
  /** Sessão do perfil 0 ou 1 nesta instância (seletor; remoto se os cabeçalhos disserem). */
  login: (index: 0 | 1, headers?: Record<string, string>) => Promise<APIRequestContext>;
};

const seeds = () => Object.fromEntries(DISCOVER_USERS.flatMap((u, i) => [
  [`WATERSONG_USERS_${i}_USERNAME`, u.username], [`WATERSONG_USERS_${i}_DISPLAY_NAME`, u.displayName],
]));

/**
 * Sobe a API extra com os dois perfis novos. `root`: pasta cadastrada (padrão: a biblioteca do Descobrir;
 * null = biblioteca vazia). Espera o scan terminar.
 */
export async function startDiscoverApi(name: string, port: number, root: string | null = DISCOVER_ROOT): Promise<DiscoverApi> {
  const inst = await startFreshInstance(name, port, seeds());
  const login = async (index: 0 | 1, headers?: Record<string, string>) => {
    const ctx = await request.newContext({ baseURL: inst.url, extraHTTPHeaders: headers });
    const list = await (await ctx.get('/api/auth/profiles')).json() as { id: string; username: string }[];
    const p = list.find((x) => x.username === DISCOVER_USERS[index].username);
    if (!p) throw new Error(`perfil ${DISCOVER_USERS[index].username} não existe na instância ${name}: ${JSON.stringify(list)}`);
    const res = await ctx.post('/api/auth/select', { data: { userId: p.id } });
    expect(res.status(), `select ${p.username}${isRemote(headers) ? ' (remoto)' : ''}: ${await res.text()}`).toBe(200);
    return ctx;
  };
  try {
    if (root) {
      const ctx = await login(0);
      const res = await ctx.post('/api/settings/roots', { data: { path: root, label: 'Descobrir' } });
      expect(res.status(), `POST /api/settings/roots: ${await res.text()}`).toBe(201);
      const end = Date.now() + 120_000;
      for (;;) {
        const s = await (await ctx.get('/api/library/scan/status')).json();
        const total = (await (await ctx.get('/api/tracks?size=1')).json()).total;
        if (s.state !== 'running' && total >= discoverManifest.tracks.length) break;
        if (s.state === 'failed' || Date.now() > end) throw new Error(`scan da biblioteca do Descobrir: ${JSON.stringify(s)}, ${total} faixas`);
        await new Promise((r) => setTimeout(r, 500));
      }
      await ctx.dispose();
    }
  } catch (e) { inst.stop(); throw e; }
  return { ...inst, login };
}

/** Todas as faixas da instância (170 cabem em uma página de 200). */
export async function discoverTracks(ctx: APIRequestContext): Promise<Track[]> {
  const res = await ctx.get('/api/tracks?size=200');
  expect(res.status()).toBe(200);
  const items: Track[] = (await res.json()).items;
  expect(items.length, 'biblioteca do Descobrir carregada').toBe(discoverManifest.tracks.length);
  return items;
}

/**
 * Tela para o e2e falando com a API extra: no modo --packaged do qa-env, a própria API serve a tela;
 * senão, um Vite extra (código exportado pelo qa-env) com VITE_API_PROXY para ela.
 */
export async function startDiscoverWeb(api: Instance, webPort: number): Promise<{ url: string; stop: () => void }> {
  const state = JSON.parse(readFileSync(join(TESTS_DIR, '.work', 'state.json'), 'utf8'));
  if (state.packaged) return { url: api.url, stop: () => {} };
  const web = join(state.source, 'apps', 'web');
  const vite = join(web, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!existsSync(vite)) throw new Error(`Vite não encontrado em ${web}; rode qa-env up sem --no-web`);
  const out = openSync(join(TESTS_DIR, '.work', `web-${webPort}.log`), 'w');
  const child = spawn(process.execPath, [vite, '--port', String(webPort), '--strictPort', '--bypass-lock'], {
    // --bypass-lock: o Vite recusa um 2º servidor no mesmo projeto (o qa-env já tem um em 5174); aqui é proposital
    cwd: web, stdio: ['ignore', out, out], windowsHide: true,
    env: { ...process.env, VITE_API_PROXY: api.url },
  });
  const stop = () => {
    if (child.pid && child.exitCode === null) {
      try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { child.kill(); }
    }
  };
  const url = `http://localhost:${webPort}`;
  const end = Date.now() + 90_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`Vite ${webPort} saiu com código ${child.exitCode}; veja tests/.work/web-${webPort}.log`);
    try { if ((await fetch(`${url}/`)).ok) break; } catch { /* subindo */ }
    if (Date.now() > end) { stop(); throw new Error(`Vite ${webPort} não subiu em 90 s`); }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return { url, stop };
}
