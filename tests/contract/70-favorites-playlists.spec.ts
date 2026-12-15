// Contrato §3.6 favoritos e playlists.
import { expect, test } from '@playwright/test';
import { allTracks, ensureScanned, expectProblem, loginAs, type Track } from '../support/api';

let tracks: Track[];
test.beforeAll(async () => {
  const ctx = await loginAs(0);
  await ensureScanned(ctx);
  tracks = await allTracks(ctx);
});
const id = (title: string) => tracks.find((t) => t.title === title)!.id;

test.describe('favoritos', () => {
  test('PUT idempotente → 204; GET mais novo primeiro; TrackDto.favorite = true', async () => {
    const ctx = await loginAs(0);
    for (const f of await (await ctx.get('/api/favorites')).json()) await ctx.delete(`/api/favorites/${f.track.id}`);
    expect((await ctx.put(`/api/favorites/${id('Correnteza')}`)).status()).toBe(204);
    await new Promise((r) => setTimeout(r, 20));
    expect((await ctx.put(`/api/favorites/${id('Maresia')}`)).status()).toBe(204);
    expect((await ctx.put(`/api/favorites/${id('Maresia')}`)).status()).toBe(204);
    const favs: { addedAt: string; track: Track }[] = await (await ctx.get('/api/favorites')).json();
    const titles = favs.map((f) => f.track.title);
    expect(titles.filter((t) => t === 'Maresia')).toHaveLength(1);
    expect(titles.indexOf('Maresia')).toBeLessThan(titles.indexOf('Correnteza'));
    expect(favs[0].addedAt).toMatch(/Z$/);
    const album = await (await ctx.get(`/api/albums/${favs[0].track.album.id}`)).json();
    expect(album.tracks.find((t: Track) => t.title === 'Maresia').favorite).toBe(true);
  });

  test('DELETE idempotente → 204 e some da lista', async () => {
    const ctx = await loginAs(0);
    await ctx.put(`/api/favorites/${id('Espuma')}`);
    expect((await ctx.delete(`/api/favorites/${id('Espuma')}`)).status()).toBe(204);
    expect((await ctx.delete(`/api/favorites/${id('Espuma')}`)).status()).toBe(204);
    const favs: { track: Track }[] = await (await ctx.get('/api/favorites')).json();
    expect(favs.map((f) => f.track.title)).not.toContain('Espuma');
  });

  test('faixa inexistente → 404', async () => {
    const ctx = await loginAs(0);
    await expectProblem(await ctx.put('/api/favorites/999999'), 404);
    await expectProblem(await ctx.delete('/api/favorites/999999'), 404);
  });
});

test.describe('playlists', () => {
  test('ciclo completo: criar → adicionar → remover posição → renomear → apagar', async () => {
    const ctx = await loginAs(0);
    const created = await ctx.post('/api/playlists', { data: { name: '  Domingo  ' } });
    expect(created.status(), await created.text()).toBe(201);
    const pl = await created.json();
    expect(pl).toMatchObject({ name: 'Domingo', trackCount: 0, durationMs: 0, coverUrls: [] });
    expect(created.headers()['location']).toMatch(new RegExp(`/api/playlists/${pl.id}$`));

    const add = await ctx.post(`/api/playlists/${pl.id}/tracks`, { data: { trackIds: [id('Correnteza'), id('Onda Longa'), id('Correnteza'), id('Pausa')] } });
    expect(add.status(), await add.text()).toBe(200);
    const full = await add.json();
    expect(full.tracks.map((t: { position: number; track: Track }) => [t.position, t.track.title])).toEqual([
      [0, 'Correnteza'], [1, 'Onda Longa'], [2, 'Correnteza'], [3, 'Pausa'],
    ]);
    expect(full.trackCount).toBe(4);
    // mosaico: capas distintas, na ordem; "Sem Capa" não entra
    expect(full.coverUrls).toHaveLength(2);

    expect((await ctx.delete(`/api/playlists/${pl.id}/tracks/1`)).status()).toBe(204);
    const after = await (await ctx.get(`/api/playlists/${pl.id}`)).json();
    expect(after.tracks.map((t: { position: number; track: Track }) => [t.position, t.track.title])).toEqual([
      [0, 'Correnteza'], [1, 'Correnteza'], [2, 'Pausa'],
    ]);
    await expectProblem(await ctx.delete(`/api/playlists/${pl.id}/tracks/9`), 404);

    const renamed = await ctx.patch(`/api/playlists/${pl.id}`, { data: { name: 'Domingo à tarde' } });
    expect(renamed.status()).toBe(200);
    expect((await renamed.json()).name).toBe('Domingo à tarde');

    expect((await ctx.delete(`/api/playlists/${pl.id}`)).status()).toBe(204);
    await expectProblem(await ctx.get(`/api/playlists/${pl.id}`), 404);
  });

  test('GET /api/playlists: mais nova primeiro', async () => {
    const ctx = await loginAs(0);
    const a = await (await ctx.post('/api/playlists', { data: { name: 'Antiga' } })).json();
    await new Promise((r) => setTimeout(r, 20));
    const b = await (await ctx.post('/api/playlists', { data: { name: 'Nova' } })).json();
    const list: { id: number }[] = await (await ctx.get('/api/playlists')).json();
    expect(list.findIndex((p) => p.id === b.id)).toBeLessThan(list.findIndex((p) => p.id === a.id));
  });

  for (const [label, name] of [['vazio', ''], ['só espaços', '   '], ['101 caracteres', 'x'.repeat(101)]] as const) {
    test(`nome ${label} → 400 com errors.name (POST e PATCH)`, async () => {
      const ctx = await loginAs(0);
      const body = await expectProblem(await ctx.post('/api/playlists', { data: { name } }), 400);
      expect(body.errors?.name).toBeTruthy();
      const pl = await (await ctx.post('/api/playlists', { data: { name: 'Valida' } })).json();
      await expectProblem(await ctx.patch(`/api/playlists/${pl.id}`, { data: { name } }), 400);
    });
  }

  test('nome com 100 caracteres após trim é aceito', async () => {
    const ctx = await loginAs(0);
    expect((await ctx.post('/api/playlists', { data: { name: ` ${'y'.repeat(100)} ` } })).status()).toBe(201);
  });

  test('adicionar: lista vazia → 400; faixa inexistente → 404; playlist inexistente → 404', async () => {
    const ctx = await loginAs(0);
    const pl = await (await ctx.post('/api/playlists', { data: { name: 'Erros' } })).json();
    await expectProblem(await ctx.post(`/api/playlists/${pl.id}/tracks`, { data: { trackIds: [] } }), 400);
    await expectProblem(await ctx.post(`/api/playlists/${pl.id}/tracks`, { data: { trackIds: [id('Pausa'), 999999] } }), 404);
    const still = await (await ctx.get(`/api/playlists/${pl.id}`)).json();
    expect(still.trackCount, 'falha não pode adicionar parcialmente').toBe(0);
    await expectProblem(await ctx.post('/api/playlists/999999/tracks', { data: { trackIds: [id('Pausa')] } }), 404);
  });
});
