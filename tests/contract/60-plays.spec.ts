// Contrato §3.5. Critério de pronto: cada reprodução gera um registro em plays com played_ms.
// v2: o id do play é UUID; o servidor resolve trackId → trackKey + cópia; recent é um por trackKey, com a cópia.
import { expect, test, type APIRequestContext } from '@playwright/test';
import { allTracks, ensureScanned, expectProblem, HEX40, loginAs, UUID, type Resolved, type Track } from '../support/api';
import { keyOf, manifest } from '../support/env';

type Recent = Resolved & { playedAt: string; source: string };

let tracks: Track[];
test.beforeAll(async () => {
  const ctx = await loginAs(0);
  await ensureScanned(ctx);
  tracks = await allTracks(ctx);
});
/** Faixa pelo título; nas duplicadas (Correnteza, Onda Longa), a do PC, salvo se o álbum for informado. */
const trackOf = (title: string, album?: string) => {
  const exp = manifest.tracks.find((t) => t.title === title && (album ? t.album === album : t.root === 'pc'))!;
  return tracks.find((t) => t.title === title && t.album.title === exp.album)!;
};
const id = (title: string, album?: string) => trackOf(title, album).id;
const recentOf = async (ctx: APIRequestContext, limit = 100): Promise<Recent[]> =>
  (await ctx.get(`/api/plays/recent?limit=${limit}`)).json();

test('POST /api/plays → 201 {id UUID}; aparece em /recent com source, playedAt e a cópia', async () => {
  const ctx = await loginAs(0);
  const startedAt = new Date(Date.now() - 10_000).toISOString().replace(/\.\d+Z$/, 'Z');
  const res = await ctx.post('/api/plays', { data: { trackId: id('Maresia'), source: 'album', startedAt, playedMs: 4200 } });
  expect(res.status(), await res.text()).toBe(201);
  expect(await res.json()).toEqual({ id: expect.stringMatching(UUID) });
  const recent = await recentOf(ctx, 5);
  const maresia = manifest.tracks.find((t) => t.title === 'Maresia')!;
  expect(recent[0]).toMatchObject({
    source: 'album', trackKey: keyOf(maresia), title: 'Maresia', artistName: 'Djanira Sintética', albumTitle: '100% Ondas',
    available: true, track: { id: id('Maresia'), title: 'Maresia' },
  });
  expect(recent[0].durationMs, 'durationMs da cópia').toBeGreaterThan(0);
  expect(recent[0].playedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
});

test('todos os sources válidos; playedMs 0 aceito; startedAt opcional', async () => {
  const ctx = await loginAs(0);
  for (const source of ['album', 'playlist', 'search', 'artist', 'queue']) {
    const res = await ctx.post('/api/plays', { data: { trackId: id('Espuma'), source, playedMs: 0 } });
    expect(res.status(), `source=${source}: ${await res.text()}`).toBe(201);
  }
});

test('recent: uma linha por faixa (a mais recente), mais nova primeiro', async () => {
  const ctx = await loginAs(0);
  // playedMs 0: o startedAt padrão é "agora − playedMs" (contrato), então com 0 a ordem segue a do envio.
  for (const title of ['Remanso', 'Pausa', 'Remanso']) {
    expect((await ctx.post('/api/plays', { data: { trackId: id(title), source: 'queue', playedMs: 0 } })).status()).toBe(201);
    await new Promise((r) => setTimeout(r, 50));
  }
  const recent = await recentOf(ctx);
  const titles = recent.map((r) => r.title);
  expect(titles[0]).toBe('Remanso');
  expect(titles[1]).toBe('Pausa');
  expect(titles.filter((t) => t === 'Remanso')).toHaveLength(1);
  const times = recent.map((r) => Date.parse(r.playedAt));
  expect(times).toEqual([...times].sort((a, b) => b - a));
  for (const r of recent) expect(r.trackKey).toMatch(HEX40);
});

test('v2: tocar a cópia MP3 e depois a FLAC de Correnteza dá UMA linha no recent (mesma trackKey)', async () => {
  const ctx = await loginAs(0);
  const mp3 = trackOf('Correnteza', 'Águas de Teste');
  const flac = trackOf('Correnteza', 'Águas de Teste - Edição HD');
  expect(mp3.trackKey).toBe(flac.trackKey);
  for (const t of [mp3, flac]) {
    expect((await ctx.post('/api/plays', { data: { trackId: t.id, source: 'album', playedMs: 0 } })).status()).toBe(201);
    await new Promise((r) => setTimeout(r, 50));
  }
  const recent = await recentOf(ctx);
  expect(recent.filter((r) => r.trackKey === mp3.trackKey)).toHaveLength(1);
  expect(recent[0].trackKey).toBe(mp3.trackKey);
  expect(recent[0].available).toBe(true);
  expect([mp3.id, flac.id]).toContain(recent[0].track?.id);
});

test('v2: "Ao Vivo" é outra chave: não some com a de estúdio no recent', async () => {
  const ctx = await loginAs(0);
  const live = trackOf('Correnteza (Ao Vivo)', 'Águas de Teste - Edição HD');
  const studio = trackOf('Correnteza', 'Águas de Teste');
  expect(live.trackKey).not.toBe(studio.trackKey);
  for (const t of [studio, live]) {
    expect((await ctx.post('/api/plays', { data: { trackId: t.id, source: 'search', playedMs: 0 } })).status()).toBe(201);
    await new Promise((r) => setTimeout(r, 50));
  }
  const keys = (await recentOf(ctx)).slice(0, 2).map((r) => r.trackKey);
  expect(keys).toEqual([live.trackKey, studio.trackKey]);
});

test('limit do recent respeitado (máx. 100)', async () => {
  const ctx = await loginAs(0);
  const r = await recentOf(ctx, 1);
  expect(r).toHaveLength(1);
  const big = await ctx.get('/api/plays/recent?limit=1000');
  expect([200, 400]).toContain(big.status());
  if (big.status() === 200) expect((await big.json()).length).toBeLessThanOrEqual(100);
});

for (const [label, data, status] of [
  ['source inválido', { source: 'radio', playedMs: 10 }, 400],
  ['playedMs negativo', { source: 'album', playedMs: -1 }, 400],
  ['sem source', { playedMs: 10 }, 400],
] as const) {
  test(`${label} → ${status}`, async () => {
    const ctx = await loginAs(0);
    await expectProblem(await ctx.post('/api/plays', { data: { trackId: id('Espuma'), ...data } }), status);
  });
}

test('faixa inexistente → 404', async () => {
  const ctx = await loginAs(0);
  await expectProblem(await ctx.post('/api/plays', { data: { trackId: 999999, source: 'album', playedMs: 10 } }), 404);
});

test('userId no corpo é ignorado (usuário vem da sessão)', async () => {
  const ana = await loginAs(0);
  const bia = await loginAs(1);
  const biaId = (await (await bia.get('/api/me')).json()).id;
  const res = await ana.post('/api/plays', { data: { trackId: id('Eco Distante'), source: 'search', playedMs: 500, userId: biaId } });
  expect(res.status()).toBe(201);
  const biaRecent = await recentOf(bia);
  expect(biaRecent.find((r) => r.title === 'Eco Distante' && r.source === 'search')).toBeUndefined();
});
