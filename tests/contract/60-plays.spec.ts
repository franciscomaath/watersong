// Contrato §3.5. Critério de pronto: cada reprodução gera um registro em plays com played_ms.
import { expect, test } from '@playwright/test';
import { allTracks, ensureScanned, expectProblem, loginAs, type Track } from '../support/api';

let tracks: Track[];
test.beforeAll(async () => {
  const ctx = await loginAs(0);
  await ensureScanned(ctx);
  tracks = await allTracks(ctx);
});
const id = (title: string) => tracks.find((t) => t.title === title)!.id;

test('POST /api/plays → 201 {id}; aparece em /recent com source e playedAt', async () => {
  const ctx = await loginAs(0);
  const startedAt = new Date(Date.now() - 10_000).toISOString().replace(/\.\d+Z$/, 'Z');
  const res = await ctx.post('/api/plays', { data: { trackId: id('Maresia'), source: 'album', startedAt, playedMs: 4200 } });
  expect(res.status(), await res.text()).toBe(201);
  expect(await res.json()).toEqual({ id: expect.any(Number) });
  const recent = await (await ctx.get('/api/plays/recent?limit=5')).json();
  expect(recent[0]).toMatchObject({ source: 'album', track: { id: id('Maresia'), title: 'Maresia' } });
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
  const recent: { track: Track; playedAt: string }[] = await (await ctx.get('/api/plays/recent?limit=100')).json();
  const titles = recent.map((r) => r.track.title);
  expect(titles[0]).toBe('Remanso');
  expect(titles[1]).toBe('Pausa');
  expect(titles.filter((t) => t === 'Remanso')).toHaveLength(1);
  const times = recent.map((r) => Date.parse(r.playedAt));
  expect(times).toEqual([...times].sort((a, b) => b - a));
});

test('limit do recent respeitado (máx. 100)', async () => {
  const ctx = await loginAs(0);
  const r = await (await ctx.get('/api/plays/recent?limit=1')).json();
  expect(r).toHaveLength(1);
  const big = await ctx.get('/api/plays/recent?limit=1000');
  expect([200, 400]).toContain(big.status());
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
  const biaRecent: { track: Track; source: string }[] = await (await bia.get('/api/plays/recent?limit=100')).json();
  expect(biaRecent.find((r) => r.track.title === 'Eco Distante' && r.source === 'search')).toBeUndefined();
});
