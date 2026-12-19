// Contrato v2 §3.7 (pastas) e §3.2 (offline). Critério de pronto 2 da etapa 1:
// "Duas pastas cadastradas são lidas; desconectar uma esconde as faixas dela; reconectar traz de volta sem reler tudo."
// Critério 4: "Favorito de faixa removida continua na lista como 'não está neste aparelho'."
//
// "Desconectar o HD" = renomear tests/.work/roots/hd (cópia das fixtures). O afterAll sempre devolve o nome.
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  disconnect, ensureRoot, expectProblem, loginAs, rootOf, roots, scanAndWait, waitIdle, waitRootStatus,
  type Favorite, type Playlist, type Track,
} from '../support/api';
import { env, manifestHd, manifestPc, sha1, TESTS_DIR } from '../support/env';

test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

const ALL = manifestPc.tracks.length + manifestHd.tracks.length;
const AO_VIVO = sha1('simon & garfunkel|ponte sintetica ao vivo'); // só existe no HD
const CORRENTEZA = sha1('joao teste|correnteza'); // MP3 no PC, FLAC no HD

let reconnect: (() => void) | null = null;
test.afterAll(() => { reconnect?.(); });

async function total(ctx: Awaited<ReturnType<typeof loginAs>>) {
  return (await (await ctx.get('/api/tracks?size=1')).json()).total as number;
}

test.describe('cadastro de pastas', () => {
  test('GET /api/settings/roots: PC e HD, online, com trackCount', async () => {
    const ctx = await loginAs(0);
    await ensureRoot(ctx, 'pc');
    await ensureRoot(ctx, 'hd');
    const pc = await rootOf(ctx, 'pc');
    const hd = await rootOf(ctx, 'hd');
    expect(pc).toMatchObject({ id: expect.any(Number), label: 'PC', enabled: true, status: 'online', trackCount: manifestPc.tracks.length });
    expect(hd).toMatchObject({ id: expect.any(Number), label: 'HD externo', enabled: true, status: 'online', trackCount: manifestHd.tracks.length });
    // contrato §1: datas em ISO-8601 UTC (o front tipa lastScanAt como string)
    for (const r of [pc, hd]) expect(r.lastScanAt, `lastScanAt de ${r.label}`).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
    const list = await roots(ctx);
    expect(list.map((r) => r.id), 'ordem por id').toEqual([...list.map((r) => r.id)].sort((a, b) => a - b));
  });

  const file = join(TESTS_DIR, '.work', 'nao-e-pasta.txt');
  for (const [label, path] of [
    ['vazio', ''],
    ['só espaços', '   '],
    ['relativo', 'musicas'],
    ['relativo com ..', '..\\musicas'],
    ['inexistente', join(TESTS_DIR, '.work', 'pasta-que-nao-existe')],
    ['arquivo, não pasta', file],
  ] as const) {
    test(`POST /api/settings/roots com caminho ${label} → 400`, async () => {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, 'x');
      const ctx = await loginAs(0);
      await expectProblem(await ctx.post('/api/settings/roots', { data: { path, label: 'x' } }), 400);
    });
  }

  test('POST sem corpo / sem path → 400', async () => {
    const ctx = await loginAs(0);
    await expectProblem(await ctx.post('/api/settings/roots', { data: {} }), 400);
  });

  test('a mesma pasta (outra caixa, / no lugar de \\, barra final) → 409', async () => {
    const ctx = await loginAs(0);
    const p = env.roots.pc;
    for (const variant of [p, p.toUpperCase(), p.replaceAll('\\', '/'), `${p}\\`, `${p.replaceAll('\\', '/')}/`]) {
      await expectProblem(await ctx.post('/api/settings/roots', { data: { path: variant } }), 409);
    }
  });

  test('pasta DENTRO de uma cadastrada → 409; pasta que CONTÉM uma cadastrada → 409', async () => {
    const ctx = await loginAs(0);
    await expectProblem(await ctx.post('/api/settings/roots', { data: { path: join(env.roots.pc, 'João Teste') } }), 409);
    await expectProblem(await ctx.post('/api/settings/roots', { data: { path: dirname(env.roots.pc) } }), 409);
  });

  test('pasta com nome que só começa igual NÃO é "dentro" (roots/pc vs roots/pc2) → 201', async () => {
    const ctx = await loginAs(0);
    const sibling = `${env.roots.pc}2`;
    mkdirSync(sibling, { recursive: true });
    await waitIdle(ctx);
    const res = await ctx.post('/api/settings/roots', { data: { path: sibling, label: 'Vazia' } });
    expect(res.status(), await res.text()).toBe(201);
    const created = await res.json();
    expect(res.headers().location ?? '', 'Location').toMatch(new RegExp(`/api/settings/roots/${created.id}$`));
    expect(created).toMatchObject({ label: 'Vazia', status: 'online', enabled: true });
    await waitIdle(ctx);
    expect((await ctx.delete(`/api/settings/roots/${created.id}`)).status()).toBe(204);
    await expectProblem(await ctx.delete(`/api/settings/roots/${created.id}`), 404);
    rmSync(sibling, { recursive: true, force: true });
  });

  test('label opcional: padrão é o nome da pasta', async () => {
    const ctx = await loginAs(0);
    const dir = join(TESTS_DIR, '.work', 'roots', 'Pasta Sem Rotulo');
    mkdirSync(dir, { recursive: true });
    await waitIdle(ctx);
    const res = await ctx.post('/api/settings/roots', { data: { path: dir } });
    expect(res.status(), await res.text()).toBe(201);
    const r = await res.json();
    expect(r.label).toBe('Pasta Sem Rotulo');
    await waitIdle(ctx);
    expect((await ctx.delete(`/api/settings/roots/${r.id}`)).status()).toBe(204);
    rmSync(dir, { recursive: true, force: true });
  });

  test('POST /api/settings/roots/{id}/scan → 202 ScanStatusDto; id inexistente → 404', async () => {
    const ctx = await loginAs(0);
    await waitIdle(ctx);
    const hd = await rootOf(ctx, 'hd');
    const res = await ctx.post(`/api/settings/roots/${hd.id}/scan`);
    expect(res.status(), await res.text()).toBe(202);
    expect(await res.json()).toHaveProperty('state');
    const s = await waitIdle(ctx);
    expect(s).toMatchObject({ state: 'idle', errors: 0, filesProcessed: 0 });
    await expectProblem(await ctx.post('/api/settings/roots/999999/scan'), 404);
  });

  test('POST /api/settings/roots/pick em teste: 503 (sem área de trabalho) ou o seletor falso (200/204)', async () => {
    const ctx = await loginAs(0);
    const res = await ctx.post('/api/settings/roots/pick');
    expect([200, 204, 503], await res.text()).toContain(res.status());
  });
});

test.describe('HD desconectado e reconectado', () => {
  test('preparação: favorito e playlist com faixa só do HD e com faixa das duas pastas', async () => {
    const ctx = await loginAs(0);
    expect(await total(ctx)).toBe(ALL);
    expect((await ctx.put(`/api/favorites/${AO_VIVO}`)).status()).toBe(204);
    expect((await ctx.put(`/api/favorites/${CORRENTEZA}`)).status()).toBe(204);
    const tracks: Track[] = (await (await ctx.get('/api/tracks?size=200')).json()).items;
    const aoVivo = tracks.find((t) => t.trackKey === AO_VIVO)!;
    const correntezaHd = tracks.find((t) => t.trackKey === CORRENTEZA && t.format === 'flac')!;
    const pl = await (await ctx.post('/api/playlists', { data: { name: 'QA offline' } })).json();
    const res = await ctx.post(`/api/playlists/${pl.id}/items`, { data: { trackIds: [aoVivo.id, correntezaHd.id] } });
    expect(res.status(), await res.text()).toBe(200);
  });

  test('desconectar: pasta offline, faixas do HD somem do catálogo, busca e stream', async () => {
    const ctx = await loginAs(0);
    const before: Track[] = (await (await ctx.get('/api/tracks?size=200')).json()).items;
    const ponte = before.find((t) => t.title === 'Ponte Sintética')!;
    const ponteAlbum = ponte.album.id;
    const simon = ponte.artist.id;
    reconnect = disconnect('hd');

    const hd = await waitRootStatus(ctx, 'hd', 'offline');
    expect(hd.status).toBe('offline');
    expect(await total(ctx)).toBe(manifestPc.tracks.length);
    await expectProblem(await ctx.get(`/api/stream/${ponte.id}`), 404);
    await expectProblem(await ctx.get(`/api/albums/${ponteAlbum}`), 404);
    await expectProblem(await ctx.get(`/api/artists/${simon}`), 404);
    const search = await (await ctx.get('/api/search?q=ponte&limit=50')).json();
    expect(search.tracks, 'busca não traz faixa de pasta offline').toHaveLength(0);
    expect(search.albums.map((a: { title: string }) => a.title)).not.toContain('Ponte de Teste');
    const albums = await (await ctx.get('/api/albums?size=200')).json();
    expect(albums.items.map((a: { title: string }) => a.title)).not.toContain('Ponte de Teste');
    const artists = await (await ctx.get('/api/artists?size=200')).json();
    expect(artists.items.map((a: { name: string }) => a.name)).not.toContain('Simon & Garfunkel');
    // João Teste continua (tem o álbum do PC), mas sem o álbum do HD
    expect(albums.items.map((a: { title: string }) => a.title)).toContain('Águas de Teste');
  });

  test('critério 4: favorito do HD fica "não está neste aparelho"; o da outra pasta cai no MP3 do PC', async () => {
    const ctx = await loginAs(0);
    const favs: Favorite[] = await (await ctx.get('/api/favorites')).json();
    const aoVivo = favs.find((f) => f.trackKey === AO_VIVO);
    expect(aoVivo, 'favorito continua na lista').toBeTruthy();
    expect(aoVivo).toMatchObject({ available: false, track: null, title: 'Ponte Sintética - Ao Vivo', artistName: 'Simon & Garfunkel', albumTitle: 'Ponte de Teste' });
    const corr = favs.find((f) => f.trackKey === CORRENTEZA)!;
    expect(corr.available).toBe(true);
    expect(corr.track?.format, 'com o HD fora, a chave resolve para o MP3 do PC').toBe('mp3');
  });

  test('playlist: item do HD indisponível (cópia mantida), contagens trackCount/availableCount', async () => {
    const ctx = await loginAs(0);
    const list: Playlist[] = await (await ctx.get('/api/playlists')).json();
    const pl = list.find((p) => p.name === 'QA offline')!;
    expect(pl).toMatchObject({ trackCount: 2, availableCount: 1 });
    const full: Playlist = await (await ctx.get(`/api/playlists/${pl.id}`)).json();
    expect(full.items!.map((i) => [i.title, i.available])).toEqual([['Ponte Sintética - Ao Vivo', false], ['Correnteza', true]]);
    expect(full.items![0].track).toBeNull();
    expect(full.items![1].track?.format).toBe('mp3');
    expect(full.durationMs, 'durationMs soma as cópias, inclusive a indisponível').toBe(full.items!.reduce((s, i) => s + (i.durationMs ?? 0), 0));
  });

  test('favoritar chave sem faixa local → 404; tirar favorito indisponível → 204', async () => {
    const ctx = await loginAs(1);
    await expectProblem(await ctx.put(`/api/favorites/${AO_VIVO}`), 404);
    const ana = await loginAs(0);
    expect((await ana.delete(`/api/favorites/${AO_VIVO}`)).status()).toBe(204);
    expect(((await (await ana.get('/api/favorites')).json()) as Favorite[]).map((f) => f.trackKey)).not.toContain(AO_VIVO);
  });

  test('scan com o HD fora: não apaga nada da pasta offline (filesRemoved 0)', async () => {
    const ctx = await loginAs(0);
    const s = await scanAndWait(ctx);
    expect(s).toMatchObject({ state: 'idle', filesRemoved: 0 });
    expect((await rootOf(ctx, 'hd')).status).toBe('offline');
  });

  test('reconectar: volta online e as faixas reaparecem sem reprocessar (filesProcessed 0)', async () => {
    const ctx = await loginAs(0);
    reconnect!();
    reconnect = null;
    await waitRootStatus(ctx, 'hd', 'online');
    expect(await total(ctx)).toBe(ALL);
    const s = await scanAndWait(ctx);
    expect(s, 'reconectar não relê os arquivos').toMatchObject({ state: 'idle', filesProcessed: 0, filesRemoved: 0, errors: 0 });
    const tracks: Track[] = (await (await ctx.get('/api/tracks?size=200')).json()).items;
    const ponte = tracks.find((t) => t.title === 'Ponte Sintética')!;
    const r = await ctx.get(`/api/stream/${ponte.id}`, { headers: { Range: 'bytes=0-99' } });
    expect(r.status()).toBe(206);
  });

  test('depois de reconectar, o item da playlist volta a tocar', async () => {
    const ctx = await loginAs(0);
    const pl = ((await (await ctx.get('/api/playlists')).json()) as Playlist[]).find((p) => p.name === 'QA offline')!;
    expect(pl).toMatchObject({ trackCount: 2, availableCount: 2 });
    const full: Playlist = await (await ctx.get(`/api/playlists/${pl.id}`)).json();
    // a cópia do item de Correnteza veio do FLAC do HD (9 s): com as duas online, a duração mais próxima é a do FLAC
    expect(full.items![1].track?.format).toBe('flac');
    expect((await ctx.delete(`/api/playlists/${pl.id}`)).status()).toBe(204);
  });
});

test.describe('arquivo apagado de pasta online', () => {
  const rel = manifestHd.tracks.find((t) => t.title === 'Silêncio de Teste - Remastered 2011')!.relPath;

  test('sai do catálogo (filesRemoved 1) e volta quando o arquivo volta', async () => {
    const ctx = await loginAs(0);
    const file = join(env.roots.hd, rel);
    rmSync(file);
    try {
      const s = await scanAndWait(ctx);
      expect(s).toMatchObject({ state: 'idle', filesRemoved: 1, errors: 0 });
      expect(await total(ctx)).toBe(ALL - 1);
      expect((await rootOf(ctx, 'hd')).status, 'pasta continua online').toBe('online');
    } finally {
      if (!existsSync(file)) copyFileSync(join(TESTS_DIR, 'fixtures', 'library-hd', rel), file);
    }
    const s2 = await scanAndWait(ctx);
    expect(s2).toMatchObject({ filesProcessed: 1, filesRemoved: 0 });
    expect(await total(ctx)).toBe(ALL);
  });
});

test.describe('remover a pasta do HD', () => {
  test('DELETE tira as faixas; favoritos ficam pela chave; cadastrar de novo traz tudo', async () => {
    const ctx = await loginAs(0);
    expect((await ctx.put(`/api/favorites/${AO_VIVO}`)).status()).toBe(204);
    await waitIdle(ctx);
    const hd = await rootOf(ctx, 'hd');
    expect((await ctx.delete(`/api/settings/roots/${hd.id}`)).status()).toBe(204);
    expect(await total(ctx)).toBe(manifestPc.tracks.length);
    const fav = ((await (await ctx.get('/api/favorites')).json()) as Favorite[]).find((f) => f.trackKey === AO_VIVO);
    expect(fav).toMatchObject({ available: false, track: null });
    await ensureRoot(ctx, 'hd');
    expect(await total(ctx)).toBe(ALL);
    const fav2 = ((await (await ctx.get('/api/favorites')).json()) as Favorite[]).find((f) => f.trackKey === AO_VIVO);
    expect(fav2?.available).toBe(true);
    expect((await ctx.delete(`/api/favorites/${AO_VIVO}`)).status()).toBe(204);
    expect((await ctx.delete(`/api/favorites/${CORRENTEZA}`)).status()).toBe(204);
  });

  test('DELETE durante o scan → 409 (ou 204 se o scan já terminou: fixtures são pequenas)', async () => {
    const ctx = await loginAs(0);
    const dir = join(TESTS_DIR, '.work', 'roots', 'temporaria');
    mkdirSync(dir, { recursive: true });
    await waitIdle(ctx);
    const r = await (await ctx.post('/api/settings/roots', { data: { path: dir } })).json();
    await waitIdle(ctx);
    const scan = await ctx.post(`/api/settings/roots/${r.id}/scan`);
    const del = await ctx.delete(`/api/settings/roots/${r.id}`);
    const running = (await scan.json()).state === 'running';
    if (del.status() === 409) expect(running, 'só 409 com scan rodando').toBe(true);
    else expect(del.status()).toBe(204);
    await waitIdle(ctx);
    if (del.status() === 409) expect((await ctx.delete(`/api/settings/roots/${r.id}`)).status()).toBe(204);
    rmSync(dir, { recursive: true, force: true });
  });
});
