// Contrato v2 §3.2. Critérios do MVP: o scan popula artistas, álbuns, faixas e capas; um segundo scan sem
// mudanças não reprocessa nada. v2: lê todas as pastas habilitadas (PC + HD), uma por vez.
// O qa-env cadastra as duas pastas; o banco é novo a cada "up".
import { utimesSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { loginAs, scanAndWait, scanStatus, waitIdle, type Page, type Track } from '../support/api';
import { env, keyOf, manifest, sha1 } from '../support/env';

test.describe.configure({ mode: 'serial' });

const TOTAL = manifest.tracks.length; // 13 (PC) + 10 (HD)

test('o catálogo tem todas as faixas das duas pastas, 0 erros', async () => {
  const ctx = await loginAs(0);
  const s = await waitIdle(ctx);
  expect(s.state, JSON.stringify(s)).toBe('idle');
  expect(s.errors).toBe(0);
  expect(s.lastError).toBeNull();
  expect(s.rootId, 'rootId fora de leitura').toBeNull();
  const tracks: Page<Track> = await (await ctx.get('/api/tracks?size=200')).json();
  expect(tracks.total).toBe(TOTAL);
});

test('2º scan sem mudanças: filesProcessed 0 e filesRemoved 0', async () => {
  const ctx = await loginAs(0);
  const s = await scanAndWait(ctx);
  expect(s).toMatchObject({ state: 'idle', filesProcessed: 0, filesRemoved: 0, errors: 0 });
  // O contrato não diz se filesSeen/filesSkipped somam as pastas do scan; o esperado aqui é a soma.
  expect.soft(s.filesSkipped, 'filesSkipped = soma das duas pastas').toBe(TOTAL);
});

test('arquivo alterado (mtime) reprocessa só ele, sem duplicar', async () => {
  const ctx = await loginAs(0);
  const target = manifest.tracks.find((t) => t.title === 'Remanso')!;
  const future = new Date(Date.now() + 60_000);
  utimesSync(join(env.roots.pc, target.relPath), future, future);
  const s = await scanAndWait(ctx);
  expect(s).toMatchObject({ state: 'idle', filesProcessed: 1, errors: 0 });
  const tracks: Page<Track> = await (await ctx.get('/api/tracks?size=200')).json();
  expect(tracks.total).toBe(TOTAL);
  expect(tracks.items.filter((t) => t.title === 'Remanso')).toHaveLength(1);
});

test('POST /scan enquanto roda → 202 com o status atual (um scan por vez no app)', async () => {
  const ctx = await loginAs(0);
  const [a, b] = await Promise.all([ctx.post('/api/library/scan'), ctx.post('/api/library/scan')]);
  expect(a.status()).toBe(202);
  expect(b.status()).toBe(202);
  const end = await waitIdle(ctx);
  expect(end).toMatchObject({ state: 'idle', errors: 0 });
  expect((await (await ctx.get('/api/tracks?size=1')).json()).total, 'scans seguidos não duplicam faixas').toBe(TOTAL);
});

test('scan extrai as tags e a trackKey de cada arquivo (expected.json + expected-hd.json)', async () => {
  const ctx = await loginAs(0);
  const tracks: Track[] = (await (await ctx.get('/api/tracks?size=200')).json()).items;
  for (const exp of manifest.tracks) {
    const t = tracks.find((x) => x.title === exp.title && x.album.title === exp.album);
    expect(t, `faixa ${exp.root}/${exp.relPath}`).toBeTruthy();
    const what = `${exp.root}: ${exp.title}`;
    expect.soft(t!.trackKey, `${what}: trackKey 40 hex`).toMatch(/^[0-9a-f]{40}$/);
    if (exp.trackKeyNorm) expect.soft(t!.trackKey, `${what}: trackKey = sha1("${exp.trackKeyNorm}")`).toBe(keyOf(exp));
    expect.soft(t!.album.title, `${what}: álbum`).toBe(exp.album);
    expect.soft(t!.format, `${what}: formato`).toBe(exp.format);
    expect.soft(t!.trackNo, `${what}: faixa`).toBe(exp.trackNo);
    expect.soft(t!.discNo, `${what}: disco`).toBe(exp.discNo);
    expect.soft(t!.year, `${what}: ano`).toBe(exp.year);
    expect.soft(t!.genre, `${what}: gênero`).toBe(exp.genre);
    expect.soft(t!.sampleRate, `${what}: sampleRate`).toBe(exp.sampleRate);
    expect.soft(t!.bitDepth, `${what}: bitDepth`).toBe(exp.bitDepth);
    if (exp.bitrateKbps) expect.soft(Math.abs(t!.bitrate! - exp.bitrateKbps), `${what}: bitrate ${t!.bitrate}`).toBeLessThanOrEqual(2);
    else expect.soft(t!.bitrate, `${what}: bitrate de FLAC preenchido`).toBeGreaterThan(0);
    expect.soft(Math.abs(t!.durationMs - exp.nominalDurationMs), `${what}: durationMs ${t!.durationMs}`).toBeLessThanOrEqual(100);
    expect.soft(t!.streamUrl).toBe(`/api/stream/${t!.id}`);
  }
});

test('artista da faixa = ARTIST; com "feat." no artista, a chave usa só o principal', async () => {
  const ctx = await loginAs(0);
  const tracks: Track[] = (await (await ctx.get('/api/tracks?size=200')).json()).items;
  const mare = tracks.find((t) => t.title === 'Maré Alta - Remastered 2011')!;
  expect(mare, 'Maré Alta - Remastered 2011 (HD)').toBeTruthy();
  expect(mare.trackKey).toBe(sha1('joao teste|mare alta'));
  const pcMare = tracks.find((t) => t.title === 'Maré Alta')!;
  expect(pcMare.trackKey, 'mesma chave do "Maré Alta" do PC').toBe(mare.trackKey);
});

test('mesma música em FLAC numa pasta e MP3 na outra: mesma trackKey', async () => {
  const ctx = await loginAs(0);
  const tracks: Track[] = (await (await ctx.get('/api/tracks?size=200')).json()).items;
  for (const [norm, n] of [['joao teste|correnteza', 2], ['djanira sintetica|onda longa', 2], ['banda silencio|eco distante', 2], ['joao teste|mare alta', 2]] as const) {
    const same = tracks.filter((t) => t.trackKey === sha1(norm));
    expect(same.length, `${norm}: ${JSON.stringify(same.map((t) => `${t.title} (${t.format}, ${t.album.title})`))}`).toBe(n);
    expect(new Set(same.map((t) => t.format)).size, `${norm}: um FLAC e um MP3`).toBe(2);
  }
});

test('"Ao Vivo" não casa com a de estúdio; "(2015 Remaster)" casa', async () => {
  const ctx = await loginAs(0);
  const tracks: Track[] = (await (await ctx.get('/api/tracks?size=200')).json()).items;
  const key = (title: string, album: string) => tracks.find((t) => t.title === title && t.album.title === album)?.trackKey;
  const hd = 'Águas de Teste - Edição HD';
  expect(key('Correnteza (Ao Vivo)', hd)).toBe(sha1('joao teste|correnteza ao vivo'));
  expect(key('Correnteza (Ao Vivo)', hd)).not.toBe(key('Correnteza', hd));
  expect(key('Ponte Sintética - Ao Vivo', 'Ponte de Teste')).not.toBe(key('Ponte Sintética', 'Ponte de Teste'));
  expect(key('Ponte Sintética (2015 Remaster)', 'Ponte de Teste')).toBe(key('Ponte Sintética', 'Ponte de Teste'));
  expect(key('Silêncio de Teste - Remastered 2011', 'Ponte de Teste')).toBe(sha1('simon & garfunkel|silencio de teste'));
  expect(key('Feira de Teste (feat. Convidada Especial)', 'Ponte de Teste')).toBe(sha1('simon & garfunkel|feira de teste'));
});

test('status final do scan tem filesRemoved e rootId (campos novos do ScanStatusDto)', async () => {
  const s = await scanStatus(await loginAs(0));
  expect(s).toHaveProperty('filesRemoved');
  expect(s).toHaveProperty('rootId');
});
