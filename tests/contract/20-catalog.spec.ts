// Contrato §3.3 (navegação) e §1 (paginação, 404). Critério: scan popula artistas, álbuns, faixas e capas.
import { expect, test } from '@playwright/test';
import { ensureScanned, expectProblem, loginAs, type Page, type Track } from '../support/api';
import { manifest } from '../support/env';

type AlbumSummary = { id: number; title: string; artist: { id: number; name: string }; year: number | null; trackCount: number; durationMs: number; coverUrl: string | null };
type ArtistSummary = { id: number; name: string; albumCount: number; trackCount: number; coverUrl: string | null };

test.beforeAll(async () => { await ensureScanned(await loginAs(0)); });

async function albums(): Promise<AlbumSummary[]> {
  const ctx = await loginAs(0);
  const page: Page<AlbumSummary> = await (await ctx.get('/api/albums?size=200')).json();
  return page.items;
}

test('GET /api/albums: os 3 álbuns + "Álbum desconhecido", com capa certa', async () => {
  const items = await albums();
  for (const a of manifest.albums) {
    const got = items.find((x) => x.title === a.title);
    expect(got, `álbum ${a.title}`).toBeTruthy();
    expect(got!.artist.name).toBe(a.artist);
    expect(got!.year).toBe(a.year);
    expect(got!.trackCount).toBe(a.trackCount);
    if (a.cover) expect(got!.coverUrl).toBe(`/api/covers/${got!.id}`);
    else expect(got!.coverUrl).toBeNull();
  }
  expect(items.map((x) => x.title)).toContain('Álbum desconhecido');
});

test('GET /api/albums/{id}: faixas em ordem de disco e faixa', async () => {
  const ctx = await loginAs(0);
  const ondas = (await albums()).find((a) => a.title === '100% Ondas')!;
  const res = await ctx.get(`/api/albums/${ondas.id}`);
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.tracks.map((t: Track) => `${t.discNo}-${t.trackNo} ${t.title}`)).toEqual([
    '1-1 Onda Longa', '1-2 Ressaca', '1-3 Espuma', '2-1 Maresia',
  ]);
  expect(body.durationMs).toBe(body.tracks.reduce((s: number, t: Track) => s + t.durationMs, 0));
});

test('GET /api/albums?sort=title|year|recent e paginação', async () => {
  const ctx = await loginAs(0);
  const byTitle: Page<AlbumSummary> = await (await ctx.get('/api/albums?sort=title&size=2&page=0')).json();
  expect(byTitle).toMatchObject({ page: 0, size: 2, total: 4 });
  expect(byTitle.items).toHaveLength(2);
  const page1: Page<AlbumSummary> = await (await ctx.get('/api/albums?sort=title&size=2&page=1')).json();
  expect(page1.items).toHaveLength(2);
  expect(page1.items.map((a) => a.id)).not.toContain(byTitle.items[0].id);

  const byYear: Page<AlbumSummary> = await (await ctx.get('/api/albums?sort=year&size=200')).json();
  const years = byYear.items.map((a) => a.year).filter((y): y is number => y != null);
  expect(years).toEqual([...years].sort((a, b) => b - a));

  expect((await ctx.get('/api/albums?sort=recent')).status()).toBe(200);
});

test('size > 200 vira 200 (contrato §1)', async () => {
  const ctx = await loginAs(0);
  for (const path of ['/api/tracks?size=1000', '/api/albums?size=201', '/api/artists?size=5000']) {
    const res = await ctx.get(path);
    expect(res.status(), path).toBe(200);
    expect((await res.json()).size, path).toBe(200);
  }
});

for (const q of ['page=-1', 'size=0', 'size=-5']) {
  test(`paginação inválida (${q}) → 400`, async () => {
    const ctx = await loginAs(0);
    for (const route of ['/api/tracks', '/api/albums', '/api/artists']) await expectProblem(await ctx.get(`${route}?${q}`), 400);
  });
}

test('GET /api/artists: inclui acento, desconhecido; ordem por sort_name', async () => {
  const ctx = await loginAs(0);
  const page: Page<ArtistSummary> = await (await ctx.get('/api/artists?size=200')).json();
  const names = page.items.map((a) => a.name);
  for (const n of ['João Teste', 'Djanira Sintética', 'Banda Silêncio', 'Artista desconhecido']) expect(names).toContain(n);
  const joao = page.items.find((a) => a.name === 'João Teste')!;
  expect(joao).toMatchObject({ albumCount: 1, trackCount: 4 });
  expect(joao.coverUrl).toMatch(/^\/api\/covers\/\d+$/);
});

test('GET /api/artists/{id}: álbuns e faixas do artista', async () => {
  const ctx = await loginAs(0);
  const page: Page<ArtistSummary> = await (await ctx.get('/api/artists?size=200')).json();
  const dj = page.items.find((a) => a.name === 'Djanira Sintética')!;
  const res = await ctx.get(`/api/artists/${dj.id}`);
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.albums.map((a: AlbumSummary) => a.title)).toEqual(['100% Ondas']);
  expect(body.tracks).toHaveLength(4);
});

test('faixa com ARTIST ≠ ALBUMARTIST: artista da faixa é o convidado, álbum continua da banda', async () => {
  const ctx = await loginAs(0);
  const tracks: Track[] = (await (await ctx.get('/api/tracks?size=200')).json()).items;
  const t = tracks.find((x) => x.title === 'Participação')!;
  expect(t.artist.name).toBe('Convidada Especial');
  const album = (await albums()).find((a) => a.id === t.album.id)!;
  expect(album.artist.name).toBe('Banda Silêncio');
  expect(album.trackCount).toBe(manifest.albums.find((a) => a.title === 'Sem Capa')!.trackCount);
});

test('arquivo sem tags: título = nome do arquivo, artista e álbum desconhecidos', async () => {
  const ctx = await loginAs(0);
  const tracks: Track[] = (await (await ctx.get('/api/tracks?size=200')).json()).items;
  const t = tracks.find((x) => x.title === 'faixa sem tags');
  expect(t, 'faixa "faixa sem tags"').toBeTruthy();
  expect(t!.artist.name).toBe('Artista desconhecido');
  expect(t!.album.title).toBe('Álbum desconhecido');
  expect(t!.coverUrl).toBeNull();
});

test('TrackDto completo; bitDepth null em MP3 e 24 no FLAC 24 bit', async () => {
  const ctx = await loginAs(0);
  // favoritos de outros testes (e2e) não podem vazar para cá
  for (const f of await (await ctx.get('/api/favorites')).json()) await ctx.delete(`/api/favorites/${f.track.id}`);
  const tracks: Track[] = (await (await ctx.get('/api/tracks?size=200')).json()).items;
  const flac = tracks.find((t) => t.title === 'Ressaca')!;
  expect(flac).toMatchObject({ format: 'flac', bitDepth: 24, sampleRate: 96000, favorite: false });
  const mp3 = tracks.find((t) => t.title === 'Correnteza')!;
  expect(mp3).toMatchObject({ format: 'mp3', bitDepth: null, favorite: false });
  for (const key of ['id', 'title', 'artist', 'album', 'trackNo', 'discNo', 'durationMs', 'genre', 'year', 'format', 'bitrate', 'sampleRate', 'bitDepth', 'coverUrl', 'streamUrl', 'favorite']) {
    expect(mp3, `TrackDto.${key}`).toHaveProperty(key);
  }
});

test('404 ProblemDetail para álbum e artista inexistentes', async () => {
  const ctx = await loginAs(0);
  await expectProblem(await ctx.get('/api/albums/999999'), 404);
  await expectProblem(await ctx.get('/api/artists/999999'), 404);
});

test('id não numérico → 400 (não 500)', async () => {
  const ctx = await loginAs(0);
  await expectProblem(await ctx.get('/api/albums/abc'), 400);
});
