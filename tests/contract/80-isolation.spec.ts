// Critério de pronto: dois usuários têm favoritos, playlists e histórico separados.
// Contrato §1: recurso de outro usuário → 404 (não revela que existe). v2: favoritos por trackKey, itens por itemId.
import { expect, test } from '@playwright/test';
import { allTracks, ensureScanned, expectProblem, loginAs, type Favorite, type Playlist, type Resolved, type Track } from '../support/api';
import { manifest } from '../support/env';

let tracks: Track[];
test.beforeAll(async () => {
  const ctx = await loginAs(0);
  await ensureScanned(ctx);
  tracks = await allTracks(ctx);
});
const trackOf = (title: string) => {
  const exp = manifest.tracks.find((t) => t.title === title && t.root === 'pc')!;
  return tracks.find((t) => t.title === title && t.album.title === exp.album)!;
};
const id = (title: string) => trackOf(title).id;
const key = (title: string) => trackOf(title).trackKey;

test('favoritos separados (lista e TrackDto.favorite)', async () => {
  const ana = await loginAs(0);
  const bia = await loginAs(1);
  await ana.put(`/api/favorites/${key('Cachoeira')}`);
  await bia.delete(`/api/favorites/${key('Cachoeira')}`);
  await bia.put(`/api/favorites/${key('Eco Distante')}`);

  const anaFavs = ((await (await ana.get('/api/favorites')).json()) as Favorite[]).map((f) => f.title);
  const biaFavs = ((await (await bia.get('/api/favorites')).json()) as Favorite[]).map((f) => f.title);
  expect(anaFavs).toContain('Cachoeira');
  expect(biaFavs).not.toContain('Cachoeira');
  expect(biaFavs).toContain('Eco Distante');

  expect((await allTracks(bia)).find((t) => t.id === id('Cachoeira'))!.favorite).toBe(false);
  expect((await allTracks(ana)).find((t) => t.id === id('Cachoeira'))!.favorite).toBe(true);
});

test('tirar favorito de um não tira do outro', async () => {
  const ana = await loginAs(0);
  const bia = await loginAs(1);
  await ana.put(`/api/favorites/${key('Remanso')}`);
  await bia.put(`/api/favorites/${key('Remanso')}`);
  expect((await bia.delete(`/api/favorites/${key('Remanso')}`)).status()).toBe(204);
  const anaFavs = ((await (await ana.get('/api/favorites')).json()) as Favorite[]).map((f) => f.trackKey);
  expect(anaFavs).toContain(key('Remanso'));
});

test('playlists separadas; playlist da outra → 404 em GET/PATCH/DELETE e nos itens', async () => {
  const ana = await loginAs(0);
  const bia = await loginAs(1);
  const pl: Playlist = await (await ana.post('/api/playlists', { data: { name: 'Só da Ana' } })).json();
  const full: Playlist = await (await ana.post(`/api/playlists/${pl.id}/items`, { data: { trackIds: [id('Remanso'), id('Pausa')] } })).json();
  const [first, second] = full.items!;

  const biaList: Playlist[] = await (await bia.get('/api/playlists')).json();
  expect(biaList.map((p) => p.id)).not.toContain(pl.id);

  await expectProblem(await bia.get(`/api/playlists/${pl.id}`), 404);
  await expectProblem(await bia.patch(`/api/playlists/${pl.id}`, { data: { name: 'Invadida' } }), 404);
  await expectProblem(await bia.post(`/api/playlists/${pl.id}/items`, { data: { trackIds: [id('Pausa')] } }), 404);
  await expectProblem(await bia.patch(`/api/playlists/${pl.id}/items/${second.id}`, { data: { afterItemId: null, beforeItemId: first.id } }), 404);
  await expectProblem(await bia.delete(`/api/playlists/${pl.id}/items/${first.id}`), 404);
  await expectProblem(await bia.delete(`/api/playlists/${pl.id}`), 404);

  // item da Ana usado numa playlist da Bia: também 404
  const biaPl: Playlist = await (await bia.post('/api/playlists', { data: { name: 'Da Bia' } })).json();
  await expectProblem(await bia.delete(`/api/playlists/${biaPl.id}/items/${first.id}`), 404);

  const still: Playlist = await (await ana.get(`/api/playlists/${pl.id}`)).json();
  expect(still).toMatchObject({ name: 'Só da Ana', trackCount: 2 });
  expect(still.items!.map((i) => i.title)).toEqual(['Remanso', 'Pausa']);
});

test('histórico separado: plays de um não aparecem no recent do outro', async () => {
  const ana = await loginAs(0);
  const bia = await loginAs(1);
  expect((await ana.post('/api/plays', { data: { trackId: id('Participação'), source: 'artist', playedMs: 3000 } })).status()).toBe(201);
  expect((await bia.post('/api/plays', { data: { trackId: id('Onda Longa'), source: 'playlist', playedMs: 7000 } })).status()).toBe(201);

  type Recent = Resolved & { source: string };
  const anaRecent: Recent[] = await (await ana.get('/api/plays/recent?limit=100')).json();
  const biaRecent: Recent[] = await (await bia.get('/api/plays/recent?limit=100')).json();
  expect(anaRecent[0].title).toBe('Participação');
  expect(biaRecent[0].title).toBe('Onda Longa');
  expect(biaRecent.find((r) => r.title === 'Participação' && r.source === 'artist')).toBeUndefined();
  expect(anaRecent.find((r) => r.title === 'Onda Longa' && r.source === 'playlist')).toBeUndefined();
});

test('catálogo é compartilhado (mesmas faixas para os dois)', async () => {
  const a = (await allTracks(await loginAs(0))).map((t) => t.id).sort();
  const b = (await allTracks(await loginAs(1))).map((t) => t.id).sort();
  expect(b).toEqual(a);
});
