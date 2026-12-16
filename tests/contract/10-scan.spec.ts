// Contrato §3.2. Critério de pronto: o scan popula artistas, álbuns, faixas e capas;
// um segundo scan sem mudanças não reprocessa nada.
import { utimesSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { loginAs, scanAndWait, scanStatus, type Page, type Track } from '../support/api';
import { env, manifest } from '../support/env';

test.describe.configure({ mode: 'serial' });

test('1º scan popula a biblioteca (todas as faixas do expected.json, 0 erros)', async () => {
  const ctx = await loginAs(0);
  const before = await scanStatus(ctx);
  const s = await scanAndWait(ctx);
  expect(s.state, JSON.stringify(s)).toBe('idle');
  expect(s.errors).toBe(0);
  expect(s.lastError).toBeNull();
  expect(s.startedAt).toBeTruthy();
  expect(s.finishedAt).toBeTruthy();
  if (!before.finishedAt) {
    // banco novo (qa-env up recria): tudo é novo
    expect(s.filesProcessed).toBe(manifest.tracks.length);
    expect(s.filesSkipped).toBe(0);
  }
  expect(s.filesProcessed + s.filesSkipped).toBe(manifest.tracks.length); // o .txt não entra

  const tracks: Page<Track> = await (await ctx.get('/api/tracks?size=200')).json();
  expect(tracks.total).toBe(manifest.tracks.length);
});

test('2º scan sem mudanças: filesProcessed 0', async () => {
  const ctx = await loginAs(0);
  const s = await scanAndWait(ctx);
  expect(s).toMatchObject({ state: 'idle', filesProcessed: 0, filesSkipped: manifest.tracks.length, errors: 0 });
});

test('scan com arquivo alterado (mtime) reprocessa só ele', async () => {
  const ctx = await loginAs(0);
  const target = manifest.tracks.find((t) => t.title === 'Remanso')!;
  const future = new Date(Date.now() + 60_000);
  utimesSync(join(env.libraryRoot, target.relPath), future, future);
  const s = await scanAndWait(ctx);
  expect(s).toMatchObject({ state: 'idle', filesProcessed: 1, filesSkipped: manifest.tracks.length - 1, errors: 0 });
  // não duplicou a faixa
  const tracks: Page<Track> = await (await ctx.get('/api/tracks?size=200')).json();
  expect(tracks.total).toBe(manifest.tracks.length);
  expect(tracks.items.filter((t) => t.title === 'Remanso')).toHaveLength(1);
});

test('POST /scan enquanto roda → 202 com o status atual (não inicia outro)', async () => {
  const ctx = await loginAs(0);
  const [a, b] = await Promise.all([ctx.post('/api/library/scan'), ctx.post('/api/library/scan')]);
  expect(a.status()).toBe(202);
  expect(b.status()).toBe(202);
  const sa = await a.json();
  const sb = await b.json();
  expect(['running', 'idle']).toContain(sb.state);
  // O scan incremental das fixtures leva poucos ms: o 2º POST pode chegar depois do 1º terminar e iniciar
  // outro (fila única). Se os dois devolveram startedAt diferentes, o 2º tem de ser posterior (nunca em paralelo).
  if (sa.state === 'running' && sb.state === 'running' && sb.startedAt !== sa.startedAt) {
    expect(Date.parse(sb.startedAt)).toBeGreaterThanOrEqual(Date.parse(sa.startedAt));
  }
  // espera terminar para não atrapalhar os próximos testes
  for (let i = 0; i < 100 && (await scanStatus(ctx)).state === 'running'; i++) await new Promise((r) => setTimeout(r, 200));
  const end = await scanStatus(ctx);
  expect(end).toMatchObject({ state: 'idle', errors: 0, filesSeen: manifest.tracks.length });
  expect((await (await ctx.get('/api/tracks?size=1')).json()).total, 'scans seguidos não duplicam faixas').toBe(manifest.tracks.length);
});

test('scan extrai as tags de cada arquivo (expected.json)', async () => {
  const ctx = await loginAs(0);
  const tracks: Track[] = (await (await ctx.get('/api/tracks?size=200')).json()).items;
  for (const exp of manifest.tracks) {
    const t = tracks.find((x) => x.title === exp.title);
    expect(t, `faixa ${exp.relPath}`).toBeTruthy();
    expect.soft(t!.artist.name, `${exp.title}: artista`).toBe(exp.artist);
    expect.soft(t!.album.title, `${exp.title}: álbum`).toBe(exp.album);
    expect.soft(t!.format, `${exp.title}: formato`).toBe(exp.format);
    expect.soft(t!.trackNo, `${exp.title}: faixa`).toBe(exp.trackNo);
    expect.soft(t!.discNo, `${exp.title}: disco`).toBe(exp.discNo);
    expect.soft(t!.year, `${exp.title}: ano`).toBe(exp.year);
    expect.soft(t!.genre, `${exp.title}: gênero`).toBe(exp.genre);
    expect.soft(t!.sampleRate, `${exp.title}: sampleRate`).toBe(exp.sampleRate);
    expect.soft(t!.bitDepth, `${exp.title}: bitDepth`).toBe(exp.bitDepth);
    // MP3: bitrate do expected.json. FLAC: o contrato diz "preenchido, lido do cabeçalho" (valor varia com o encoder).
    if (exp.bitrateKbps) expect.soft(Math.abs(t!.bitrate! - exp.bitrateKbps), `${exp.title}: bitrate ${t!.bitrate}`).toBeLessThanOrEqual(2);
    else expect.soft(t!.bitrate, `${exp.title}: bitrate de FLAC preenchido`).toBeGreaterThan(0);
    // durationMs vem do cabeçalho: ±100 ms do nominal e do medido pelo ffprobe.
    expect.soft(Math.abs(t!.durationMs - exp.nominalDurationMs), `${exp.title}: durationMs ${t!.durationMs} vs nominal`).toBeLessThanOrEqual(100);
    expect.soft(Math.abs(t!.durationMs - exp.probedDurationMs), `${exp.title}: durationMs ${t!.durationMs} vs ffprobe`).toBeLessThanOrEqual(100);
    expect.soft(t!.streamUrl).toBe(`/api/stream/${t!.id}`);
  }
});
