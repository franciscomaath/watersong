// Contrato §3.4 capas. Critério: o scan popula capas (embutida, folder.jpg e cover.jpg), em miniaturas.
// v2: cache em WATERSONG_DATA_DIR/covers; álbuns do HD externo também.
import { expect, test } from '@playwright/test';
import { ensureScanned, expectProblem, loginAs } from '../support/api';

type AlbumSummary = { id: number; title: string; coverUrl: string | null };
let byTitle: Record<string, AlbumSummary>;

test.beforeAll(async () => {
  const ctx = await loginAs(0);
  await ensureScanned(ctx);
  const items: AlbumSummary[] = (await (await ctx.get('/api/albums?size=200')).json()).items;
  byTitle = Object.fromEntries(items.map((a) => [a.title, a]));
});

/** Largura e altura de um JPEG (lê o marcador SOFn). */
function jpegSize(buf: Buffer): { w: number; h: number } {
  expect(buf[0] === 0xff && buf[1] === 0xd8, 'não é JPEG').toBe(true);
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error('SOF não encontrado');
}

// embutida (PC), folder.jpg (PC), cover.jpg (HD), embutida em MP3 (HD)
for (const album of ['Águas de Teste', '100% Ondas', 'Águas de Teste - Edição HD', 'Ponte de Teste']) {
  test(`${album}: miniaturas quadradas 96/300/600 em JPEG, cache e ETag`, async () => {
    const ctx = await loginAs(0);
    const a = byTitle[album];
    expect(a.coverUrl).toBe(`/api/covers/${a.id}`);
    for (const size of [96, 300, 600]) {
      const res = await ctx.get(`${a.coverUrl}?size=${size}`);
      expect(res.status(), `size=${size}`).toBe(200);
      expect(res.headers()['content-type']).toContain('image/jpeg');
      expect(jpegSize(await res.body())).toEqual({ w: size, h: size });
    }
    const def = await ctx.get(a.coverUrl!);
    expect(jpegSize(await def.body())).toEqual({ w: 300, h: 300 });
    expect(def.headers()['cache-control']).toMatch(/private/);
    expect(def.headers()['cache-control']).toMatch(/max-age=604800/);
    const etag = def.headers()['etag'];
    expect(etag).toBeTruthy();
    const again = await ctx.get(a.coverUrl!, { headers: { 'If-None-Match': etag } });
    expect(again.status()).toBe(304);
  });
}

test('size inválido → 400', async () => {
  const ctx = await loginAs(0);
  await expectProblem(await ctx.get(`/api/covers/${byTitle['Águas de Teste'].id}?size=123`), 400);
});

for (const album of ['Sem Capa', 'Encontros de Teste']) {
  test(`álbum sem capa (${album}) → coverUrl null e /api/covers → 404`, async () => {
    const ctx = await loginAs(0);
    const a = byTitle[album];
    expect(a, album).toBeTruthy();
    expect(a.coverUrl).toBeNull();
    await expectProblem(await ctx.get(`/api/covers/${a.id}`), 404);
  });
}
