// Critério de pronto: dois usuários têm favoritos, playlists e histórico separados.
// Contrato §1: recurso de outro usuário → 404 (não revela que existe).
import { expect, test } from '@playwright/test';
import { allTracks, ensureScanned, expectProblem, loginAs, type Track } from '../support/api';

let tracks: Track[];
test.beforeAll(async () => {
  const ctx = await loginAs(0);
  await ensureScanned(ctx);
  tracks = await allTracks(ctx);
});
const id = (title: string) => tracks.find((t) => t.title === title)!.id;

test('favoritos separados (lista e TrackDto.favorite)', async () => {
  const ana = await loginAs(0);
  const bia = await loginAs(1);
  await ana.put(`/api/favorites/${id('Cachoeira')}`);
  await bia.delete(`/api/favorites/${id('Cachoeira')}`);
  await bia.put(`/api/favorites/${id('Eco Distante')}`);

  const anaFavs = (await (await ana.get('/api/favorites')).json()).map((f: { track: Track }) => f.track.title);
  const biaFavs = (await (await bia.get('/api/favorites')).json()).map((f: { track: Track }) => f.track.title);
  expect(anaFavs).toContain('Cachoeira');
  expect(biaFavs).not.toContain('Cachoeira');
  expect(biaFavs).toContain('Eco Distante');

  const asBia: Track[] = await allTracks(bia);
  expect(asBia.find((t) => t.title === 'Cachoeira')!.favorite).toBe(false);
  const asAna: Track[] = await allTracks(ana);
  expect(asAna.find((t) => t.title === 'Cachoeira')!.favorite).toBe(true);
});

test('playlists separadas; playlist da outra → 404 em GET/PATCH/DELETE/tracks', async () => {
  const ana = await loginAs(0);
  const bia = await loginAs(1);
  const pl = await (await ana.post('/api/playlists', { data: { name: 'Só da Ana' } })).json();
  await ana.post(`/api/playlists/${pl.id}/tracks`, { data: { trackIds: [id('Remanso')] } });

  const biaList: { id: number }[] = await (await bia.get('/api/playlists')).json();
  expect(biaList.map((p) => p.id)).not.toContain(pl.id);

  await expectProblem(await bia.get(`/api/playlists/${pl.id}`), 404);
  await expectProblem(await bia.patch(`/api/playlists/${pl.id}`, { data: { name: 'Invadida' } }), 404);
  await expectProblem(await bia.post(`/api/playlists/${pl.id}/tracks`, { data: { trackIds: [id('Pausa')] } }), 404);
  await expectProblem(await bia.delete(`/api/playlists/${pl.id}/tracks/0`), 404);
  await expectProblem(await bia.delete(`/api/playlists/${pl.id}`), 404);

  const still = await (await ana.get(`/api/playlists/${pl.id}`)).json();
  expect(still).toMatchObject({ name: 'Só da Ana', trackCount: 1 });
});

test('histórico separado: plays de um não aparecem no recent do outro', async () => {
  const ana = await loginAs(0);
  const bia = await loginAs(1);
  expect((await ana.post('/api/plays', { data: { trackId: id('Participação'), source: 'artist', playedMs: 3000 } })).status()).toBe(201);
  expect((await bia.post('/api/plays', { data: { trackId: id('Onda Longa'), source: 'playlist', playedMs: 7000 } })).status()).toBe(201);

  const anaRecent: { track: Track; source: string }[] = await (await ana.get('/api/plays/recent?limit=100')).json();
  const biaRecent: { track: Track; source: string }[] = await (await bia.get('/api/plays/recent?limit=100')).json();
  expect(anaRecent[0].track.title).toBe('Participação');
  expect(biaRecent[0].track.title).toBe('Onda Longa');
  expect(biaRecent.find((r) => r.track.title === 'Participação' && r.source === 'artist')).toBeUndefined();
  expect(anaRecent.find((r) => r.track.title === 'Onda Longa' && r.source === 'playlist')).toBeUndefined();
});

test('catálogo é compartilhado (mesmas faixas para os dois)', async () => {
  const a = (await allTracks(await loginAs(0))).map((t) => t.id).sort();
  const b = (await allTracks(await loginAs(1))).map((t) => t.id).sort();
  expect(b).toEqual(a);
});
