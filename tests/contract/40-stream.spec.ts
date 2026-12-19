// Contrato §3.4 stream. Critério de pronto: arrastar a barra funciona (206 + Content-Range).
import { readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { allTracks, ensureScanned, expectProblem, loginAs, type Track } from '../support/api';
import { env, manifest, type RootKey } from '../support/env';

let tracks: Track[];
test.beforeAll(async () => {
  const ctx = await loginAs(0);
  await ensureScanned(ctx);
  tracks = await allTracks(ctx);
});

/** Arquivo original da faixa (pasta do PC, salvo se root = 'hd'). */
function fileOf(title: string, root: RootKey = 'pc') {
  const exp = manifest.tracks.find((t) => t.title === title && t.root === root)!;
  return readFileSync(join(env.roots[root], exp.relPath));
}
/** Faixa do catálogo; "Correnteza" existe nas duas pastas: MP3 no PC, FLAC no HD. */
function trackOf(title: string, root: RootKey = 'pc'): Track {
  const exp = manifest.tracks.find((t) => t.title === title && t.root === root)!;
  return tracks.find((x) => x.title === title && x.album.title === exp.album)!;
}

for (const [title, mime, root] of [['Correnteza', 'audio/mpeg', 'pc'], ['Ressaca', 'audio/flac', 'pc'], ['Correnteza', 'audio/flac', 'hd']] as const) {
  test(`${title} (${root}): sem Range → 200, arquivo inteiro, Accept-Ranges, ${mime}`, async () => {
    const ctx = await loginAs(0);
    const t = trackOf(title, root);
    const res = await ctx.get(t.streamUrl);
    expect(res.status()).toBe(200);
    expect(res.headers()['accept-ranges']).toBe('bytes');
    expect(res.headers()['content-type']).toContain(mime);
    const body = await res.body();
    expect(body.equals(fileOf(title, root))).toBe(true);
  });

  test(`${title} (${root}): Range no meio → 206 + Content-Range e bytes certos`, async () => {
    const ctx = await loginAs(0);
    const t = trackOf(title, root);
    const file = fileOf(title, root);
    const a = Math.floor(file.length / 2);
    const b = a + 999;
    const res = await ctx.get(t.streamUrl, { headers: { Range: `bytes=${a}-${b}` } });
    expect(res.status()).toBe(206);
    expect(res.headers()['content-range']).toBe(`bytes ${a}-${b}/${file.length}`);
    expect(Number(res.headers()['content-length'])).toBe(1000);
    expect((await res.body()).equals(file.subarray(a, b + 1))).toBe(true);
  });
}

test('Range aberto (bytes=a-) e sufixo (bytes=-n)', async () => {
  const ctx = await loginAs(0);
  const t = trackOf('Onda Longa');
  const file = fileOf('Onda Longa');
  const open = await ctx.get(t.streamUrl, { headers: { Range: `bytes=${file.length - 500}-` } });
  expect(open.status()).toBe(206);
  expect(open.headers()['content-range']).toBe(`bytes ${file.length - 500}-${file.length - 1}/${file.length}`);
  const suffix = await ctx.get(t.streamUrl, { headers: { Range: 'bytes=-100' } });
  expect(suffix.status()).toBe(206);
  expect((await suffix.body()).equals(file.subarray(file.length - 100))).toBe(true);
});

test('Range fora do arquivo → 416', async () => {
  const ctx = await loginAs(0);
  const t = trackOf('Espuma');
  const size = fileOf('Espuma').length;
  const res = await ctx.get(t.streamUrl, { headers: { Range: `bytes=${size + 10}-${size + 20}` } });
  expect(res.status()).toBe(416);
  expect(res.headers()['content-range']).toBe(`bytes */${size}`);
  // 416 é erro: não pode mandar o arquivo de áudio inteiro junto (BUG-002).
  expect(res.headers()['content-type'] ?? '', 'Content-Type do 416').not.toMatch(/^audio\//);
  expect((await res.body()).length, 'corpo do 416 não pode ser o arquivo').toBeLessThan(size);
});

test('faixa inexistente → 404', async () => {
  const ctx = await loginAs(0);
  await expectProblem(await ctx.get('/api/stream/999999'), 404);
});

test('arquivo sumido do disco → 404 (faixa continua no banco)', async () => {
  const ctx = await loginAs(0);
  const exp = manifest.tracks.find((t) => t.title === 'Cachoeira' && t.root === 'pc')!;
  const t = trackOf('Cachoeira');
  const path = join(env.roots.pc, exp.relPath);
  renameSync(path, `${path}.sumiu`);
  try {
    await expectProblem(await ctx.get(t.streamUrl), 404);
  } finally {
    renameSync(`${path}.sumiu`, path);
  }
  expect((await ctx.get(t.streamUrl, { headers: { Range: 'bytes=0-9' } })).status()).toBe(206);
});

test('path traversal no id não vaza arquivo', async () => {
  const ctx = await loginAs(0);
  const res = await ctx.get('/api/stream/..%2F..%2Fpom.xml');
  const body = await res.text();
  // Direto na API: 400/404. Atrás do nginx o caminho é normalizado para /pom.xml
  // e cai no fallback do SPA (200 index.html). O que importa: o arquivo não vaza.
  expect(body).not.toContain('<project');
  expect(body).not.toContain('<artifactId>');
  if (res.status() === 200) expect(res.headers()['content-type']).toMatch(/^text\/html/);
  else expect([400, 404]).toContain(res.status());
});
