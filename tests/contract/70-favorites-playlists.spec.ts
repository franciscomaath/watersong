// Contrato §3.6 favoritos e playlists (v2: por trackKey; itens por itemId com position fracionária).
// O caso "pasta offline" (available:false, cópia mantida) fica em 15-roots-offline.
import { expect, test } from '@playwright/test';
import {
  allTracks, ensureScanned, expectProblem, HEX40, loginAs, UUID,
  type Favorite, type Playlist, type PlaylistItem, type Track,
} from '../support/api';
import { manifest } from '../support/env';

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
const key = (title: string, album?: string) => trackOf(title, album).trackKey;
/** Chave bem formada que não existe em nenhuma pasta. */
const NO_KEY = 'f'.repeat(40);
const NO_UUID = '01940f3b-0000-7000-8000-000000000000';
const byteOrder = (a: string, b: string) => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
const titles = (pl: Playlist) => pl.items!.map((i) => i.title);
const expectSorted = (items: PlaylistItem[]) => {
  const pos = items.map((i) => i.position);
  expect(pos, 'items em ordem crescente de position (bytes)').toEqual([...pos].sort(byteOrder));
  expect(new Set(pos).size, 'positions distintas').toBe(pos.length);
};

test.describe('favoritos', () => {
  test('PUT idempotente → 204; GET mais novo primeiro, com a cópia e a faixa resolvida', async () => {
    const ctx = await loginAs(0);
    for (const f of (await (await ctx.get('/api/favorites')).json()) as Favorite[]) await ctx.delete(`/api/favorites/${f.trackKey}`);
    expect((await ctx.put(`/api/favorites/${key('Correnteza')}`)).status()).toBe(204);
    await new Promise((r) => setTimeout(r, 20));
    expect((await ctx.put(`/api/favorites/${key('Maresia')}`)).status()).toBe(204);
    expect((await ctx.put(`/api/favorites/${key('Maresia')}`)).status()).toBe(204);
    const favs: Favorite[] = await (await ctx.get('/api/favorites')).json();
    expect(favs.map((f) => f.title)).toEqual(['Maresia', 'Correnteza']);
    expect(favs[0]).toMatchObject({
      id: expect.stringMatching(UUID), trackKey: key('Maresia'), title: 'Maresia', artistName: 'Djanira Sintética',
      albumTitle: '100% Ondas', available: true, track: { id: id('Maresia'), title: 'Maresia', favorite: true },
    });
    expect(favs[0].addedAt).toMatch(/Z$/);
    expect(favs[0].durationMs).toBeGreaterThan(0);
    const album = await (await ctx.get(`/api/albums/${trackOf('Maresia').album.id}`)).json();
    expect(album.tracks.find((t: Track) => t.title === 'Maresia').favorite).toBe(true);
  });

  test('v2: favoritar Correnteza marca as duas cópias (MP3 do PC e FLAC do HD): é a mesma chave', async () => {
    const ctx = await loginAs(0);
    const mp3 = trackOf('Correnteza', 'Águas de Teste');
    const flac = trackOf('Correnteza', 'Águas de Teste - Edição HD');
    expect(mp3.trackKey).toBe(flac.trackKey);
    expect((await ctx.put(`/api/favorites/${mp3.trackKey}`)).status()).toBe(204);
    const all = await allTracks(ctx);
    expect(all.find((t) => t.id === mp3.id)!.favorite).toBe(true);
    expect(all.find((t) => t.id === flac.id)!.favorite).toBe(true);
    const favs: Favorite[] = await (await ctx.get('/api/favorites')).json();
    expect(favs.filter((f) => f.trackKey === mp3.trackKey), 'uma linha só').toHaveLength(1);
    // "Ao Vivo" é outra chave: não fica favorita junto
    expect(all.find((t) => t.title === 'Correnteza (Ao Vivo)')!.favorite).toBe(false);
  });

  test('DELETE idempotente → 204 e some da lista', async () => {
    const ctx = await loginAs(0);
    await ctx.put(`/api/favorites/${key('Espuma')}`);
    expect((await ctx.delete(`/api/favorites/${key('Espuma')}`)).status()).toBe(204);
    expect((await ctx.delete(`/api/favorites/${key('Espuma')}`)).status()).toBe(204);
    const favs: Favorite[] = await (await ctx.get('/api/favorites')).json();
    expect(favs.map((f) => f.title)).not.toContain('Espuma');
  });

  test('chave sem faixa local: PUT → 404; DELETE → 204 (funciona sem a faixa)', async () => {
    const ctx = await loginAs(0);
    await expectProblem(await ctx.put(`/api/favorites/${NO_KEY}`), 404);
    expect((await ctx.delete(`/api/favorites/${NO_KEY}`)).status()).toBe(204);
  });

  for (const [label, bad] of [['id numérico (formato MVP)', '301'], ['39 hex', 'a'.repeat(39)], ['maiúsculas', 'A'.repeat(40)], ['não hex', 'g'.repeat(40)]] as const) {
    test(`chave inválida (${label}) → 400 em PUT e DELETE`, async () => {
      const ctx = await loginAs(0);
      await expectProblem(await ctx.put(`/api/favorites/${bad}`), 400);
      await expectProblem(await ctx.delete(`/api/favorites/${bad}`), 400);
    });
  }
});

test.describe('playlists', () => {
  test('ciclo completo: criar → adicionar → mover → remover item → renomear → apagar', async () => {
    const ctx = await loginAs(0);
    const created = await ctx.post('/api/playlists', { data: { name: '  Domingo  ' } });
    expect(created.status(), await created.text()).toBe(201);
    const pl: Playlist = await created.json();
    expect(pl.id).toMatch(UUID);
    expect(pl).toMatchObject({ name: 'Domingo', trackCount: 0, availableCount: 0, durationMs: 0, coverUrls: [] });
    expect(created.headers()['location']).toMatch(new RegExp(`/api/playlists/${pl.id}$`));

    const add = await ctx.post(`/api/playlists/${pl.id}/items`, { data: { trackIds: [id('Correnteza'), id('Onda Longa'), id('Correnteza'), id('Pausa')] } });
    expect(add.status(), await add.text()).toBe(200);
    const full: Playlist = await add.json();
    expect(titles(full)).toEqual(['Correnteza', 'Onda Longa', 'Correnteza', 'Pausa']);
    expectSorted(full.items!);
    for (const it of full.items!) {
      expect(it.id).toMatch(UUID);
      expect(it.trackKey).toMatch(HEX40);
      expect(it.available).toBe(true);
      expect(it.track?.trackKey).toBe(it.trackKey);
    }
    expect(new Set(full.items!.map((i) => i.id)).size, 'repetir a faixa gera itens distintos').toBe(4);
    expect(full).toMatchObject({ trackCount: 4, availableCount: 4 });
    expect(full.durationMs).toBe(full.items!.reduce((s, i) => s + (i.durationMs ?? 0), 0));
    // mosaico: capas distintas, na ordem; "Sem Capa" não entra
    expect(full.coverUrls).toHaveLength(2);

    // mover "Pausa" (último) para o início
    const [a, b, c, d] = full.items!;
    const moved = await ctx.patch(`/api/playlists/${pl.id}/items/${d.id}`, { data: { afterItemId: null, beforeItemId: a.id } });
    expect(moved.status(), await moved.text()).toBe(200);
    const afterMove: Playlist = await moved.json();
    expect(titles(afterMove)).toEqual(['Pausa', 'Correnteza', 'Onda Longa', 'Correnteza']);
    expectSorted(afterMove.items!);
    const posOf = (p: Playlist, itemId: string) => p.items!.find((i) => i.id === itemId)!.position;
    expect(posOf(afterMove, a.id), 'mover não mexe na position dos outros').toBe(a.position);
    expect(posOf(afterMove, b.id)).toBe(b.position);

    // mover para o meio (entre Pausa e o 1º Correnteza) e depois para o fim
    const mid = await ctx.patch(`/api/playlists/${pl.id}/items/${b.id}`, { data: { afterItemId: d.id, beforeItemId: a.id } });
    expect(mid.status(), await mid.text()).toBe(200);
    expect(titles(await mid.json())).toEqual(['Pausa', 'Onda Longa', 'Correnteza', 'Correnteza']);
    const last = await ctx.patch(`/api/playlists/${pl.id}/items/${d.id}`, { data: { afterItemId: c.id, beforeItemId: null } });
    expect(last.status(), await last.text()).toBe(200);
    expect(titles(await last.json())).toEqual(['Onda Longa', 'Correnteza', 'Correnteza', 'Pausa']);

    // remover um item: 204, os outros mantêm a position
    const before: Playlist = await (await ctx.get(`/api/playlists/${pl.id}`)).json();
    expect((await ctx.delete(`/api/playlists/${pl.id}/items/${b.id}`)).status()).toBe(204);
    const after: Playlist = await (await ctx.get(`/api/playlists/${pl.id}`)).json();
    expect(titles(after)).toEqual(['Correnteza', 'Correnteza', 'Pausa']);
    for (const it of after.items!) expect(it.position).toBe(posOf(before, it.id));
    expect(after.trackCount).toBe(3);
    await expectProblem(await ctx.delete(`/api/playlists/${pl.id}/items/${b.id}`), 404);
    await expectProblem(await ctx.delete(`/api/playlists/${pl.id}/items/${NO_UUID}`), 404);

    const renamed = await ctx.patch(`/api/playlists/${pl.id}`, { data: { name: 'Domingo à tarde' } });
    expect(renamed.status()).toBe(200);
    expect((await renamed.json()).name).toBe('Domingo à tarde');

    expect((await ctx.delete(`/api/playlists/${pl.id}`)).status()).toBe(204);
    await expectProblem(await ctx.get(`/api/playlists/${pl.id}`), 404);
    const list: Playlist[] = await (await ctx.get('/api/playlists')).json();
    expect(list.map((p) => p.id)).not.toContain(pl.id);
  });

  test('mover: vizinhos que não são consecutivos → 400; item ou playlist inexistente → 404', async () => {
    const ctx = await loginAs(0);
    const pl: Playlist = await (await ctx.post('/api/playlists', { data: { name: 'Mover' } })).json();
    const full: Playlist = await (await ctx.post(`/api/playlists/${pl.id}/items`, { data: { trackIds: [id('Remanso'), id('Pausa'), id('Espuma'), id('Maresia')] } })).json();
    const [a, b, c, d] = full.items!;
    await expectProblem(await ctx.patch(`/api/playlists/${pl.id}/items/${d.id}`, { data: { afterItemId: a.id, beforeItemId: c.id } }), 400);
    await expectProblem(await ctx.patch(`/api/playlists/${pl.id}/items/${a.id}`, { data: { afterItemId: null, beforeItemId: null } }), 400);
    await expectProblem(await ctx.patch(`/api/playlists/${pl.id}/items/${NO_UUID}`, { data: { afterItemId: null, beforeItemId: a.id } }), 404);
    await expectProblem(await ctx.patch(`/api/playlists/${NO_UUID}/items/${b.id}`, { data: { afterItemId: null, beforeItemId: a.id } }), 404);
    const still: Playlist = await (await ctx.get(`/api/playlists/${pl.id}`)).json();
    expect(titles(still), 'erro não reordena').toEqual(['Remanso', 'Pausa', 'Espuma', 'Maresia']);
  });

  test('muitos movimentos para o mesmo ponto: positions continuam distintas e em ordem', async () => {
    const ctx = await loginAs(0);
    const pl: Playlist = await (await ctx.post('/api/playlists', { data: { name: 'Fracionário' } })).json();
    let full: Playlist = await (await ctx.post(`/api/playlists/${pl.id}/items`, { data: { trackIds: [id('Remanso'), id('Pausa'), id('Espuma')] } })).json();
    // sempre põe o último entre o 1º e o 2º: força o índice a "afinar" o mesmo intervalo
    for (let i = 0; i < 25; i++) {
      const [first, second] = full.items!;
      const lastItem = full.items![full.items!.length - 1];
      const res = await ctx.patch(`/api/playlists/${pl.id}/items/${lastItem.id}`, { data: { afterItemId: first.id, beforeItemId: second.id } });
      expect(res.status(), `movimento ${i + 1}: ${await res.text()}`).toBe(200);
      full = await res.json();
      expectSorted(full.items!);
    }
    expect(full.items).toHaveLength(3);
  });

  test('GET /api/playlists: mais nova primeiro, com availableCount', async () => {
    const ctx = await loginAs(0);
    const a: Playlist = await (await ctx.post('/api/playlists', { data: { name: 'Antiga' } })).json();
    await new Promise((r) => setTimeout(r, 20));
    const b: Playlist = await (await ctx.post('/api/playlists', { data: { name: 'Nova' } })).json();
    const list: Playlist[] = await (await ctx.get('/api/playlists')).json();
    expect(list.findIndex((p) => p.id === b.id)).toBeLessThan(list.findIndex((p) => p.id === a.id));
    for (const p of list) {
      expect(p).toHaveProperty('availableCount');
      expect(p).not.toHaveProperty('items');
    }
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

  test('adicionar: lista vazia → 400; faixa inexistente → 404 sem adicionar parcialmente; playlist inexistente → 404', async () => {
    const ctx = await loginAs(0);
    const pl = await (await ctx.post('/api/playlists', { data: { name: 'Erros' } })).json();
    await expectProblem(await ctx.post(`/api/playlists/${pl.id}/items`, { data: { trackIds: [] } }), 400);
    await expectProblem(await ctx.post(`/api/playlists/${pl.id}/items`, { data: { trackIds: [id('Pausa'), 999999] } }), 404);
    const still = await (await ctx.get(`/api/playlists/${pl.id}`)).json();
    expect(still.trackCount, 'falha não pode adicionar parcialmente').toBe(0);
    await expectProblem(await ctx.post(`/api/playlists/${NO_UUID}/items`, { data: { trackIds: [id('Pausa')] } }), 404);
  });

  test('id de playlist que não é UUID → 404 ou 400 (nunca 500)', async () => {
    const ctx = await loginAs(0);
    const res = await ctx.get('/api/playlists/999999');
    expect([400, 404], await res.text()).toContain(res.status());
  });

  test('v2: rotas antigas /tracks saíram (POST e DELETE → 404/405)', async () => {
    const ctx = await loginAs(0);
    const pl = await (await ctx.post('/api/playlists', { data: { name: 'Rotas antigas' } })).json();
    const post = await ctx.post(`/api/playlists/${pl.id}/tracks`, { data: { trackIds: [id('Pausa')] } });
    expect([404, 405], await post.text()).toContain(post.status());
    const del = await ctx.delete(`/api/playlists/${pl.id}/tracks/0`);
    expect([404, 405]).toContain(del.status());
    expect((await (await ctx.get(`/api/playlists/${pl.id}`)).json()).trackCount).toBe(0);
  });
});
