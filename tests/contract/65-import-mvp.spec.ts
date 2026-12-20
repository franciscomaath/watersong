// Contrato v2 §3.7: POST /api/settings/import/mvp (uma vez só; 409 na segunda; 400 formato errado).
// Corpo: fixtures/mvp-export.json (inventado, gerado por fixtures/track-key-table.mjs). Resultado esperado:
// fixtures/mvp-export.expected.json. A playlist "Tabela track_key" tem um item por caso de
// fixtures/track-key-cases.json, na ordem: o trackKey de cada item confere a regra do SPEC pela API.
//
// A importação marca o banco; para rodar de novo: node scripts/qa-env.mjs up (banco novo).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { anon, expectProblem, loginAs, REMOTE, type Favorite, type Playlist, type Resolved } from '../support/api';
import { sha1, TESTS_DIR } from '../support/env';

test.describe.configure({ mode: 'serial' });

const fx = (name: string) => JSON.parse(readFileSync(join(TESTS_DIR, 'fixtures', name), 'utf8'));
const body = fx('mvp-export.json');
const expected = fx('mvp-export.expected.json');
const cases: { id: string; artist: string; title: string; expected: string; ambiguous?: boolean; note: string }[] = fx('track-key-cases.json').cases;

test.describe('formato inválido → 400 (antes de importar)', () => {
  for (const [label, data] of [
    ['format errado', { ...body, format: 'outra-coisa' }],
    ['sem format', { ...body, format: undefined }],
    ['version 2', { ...body, version: 2 }],
    ['version "1" (texto)', { ...body, version: '1' }],
    ['sem version', { ...body, version: undefined }],
    ['lista em vez de objeto', [body]],
  ] as const) {
    test(label, async () => {
      const ctx = await loginAs(0);
      await expectProblem(await ctx.post('/api/settings/import/mvp', { data }), 400);
    });
  }

  test('JSON quebrado → 400 (não 500)', async () => {
    const ctx = await loginAs(0);
    const res = await ctx.post('/api/settings/import/mvp', { headers: { 'Content-Type': 'application/json' }, data: '{"format":"watersong-mvp-export",' });
    await expectProblem(res, 400);
  });

  test('sem sessão → 401; pelo Tailscale → 403', async () => {
    await expectProblem(await (await anon()).post('/api/settings/import/mvp', { data: body }), 401);
    await expectProblem(await (await anon(REMOTE)).post('/api/settings/import/mvp', { data: body }), 403);
  });
});

let usado = false; // banco já mexido pelas suítes anteriores (rodada completa)
let importou = false; // a importação aconteceu nesta rodada (senão outras suítes já mexeram no que entrou)

test.describe('importação', () => {
  test('1ª importação → 200 com as contagens; perfil sem par local é pulado', async () => {
    // A contagem é do que entrou de fato: favorito com a mesma chave já existente, inclusive apagado (a marca de
    // exclusão fica para o sync), não entra de novo (ON CONFLICT DO NOTHING). Na suíte completa, o 15-roots-offline
    // apaga o favorito Correnteza da Ana antes daqui; então o número exato só vale com o banco novo.
    const ctx = await loginAs(0);
    usado = ((await (await ctx.get('/api/plays/recent?limit=1')).json()) as unknown[]).length > 0;
    const res = await ctx.post('/api/settings/import/mvp', { data: body });
    test.skip(res.status() === 409, 'banco já tinha importação: rode "node scripts/qa-env.mjs up" para um banco novo');
    expect(res.status(), await res.text()).toBe(200);
    importou = true;
    const got = await res.json();
    if (!usado) {
      expect(got).toEqual(expected);
    } else {
      test.info().annotations.push({ type: 'banco usado', description: `favoritos importados: ${got.imported.favorites} de ${expected.imported.favorites}` });
      expect(got).toEqual({ ...expected, imported: { ...expected.imported, favorites: expect.any(Number) } });
      expect(got.imported.favorites).toBeLessThanOrEqual(expected.imported.favorites);
    }
  });

  test('2ª importação → 409 (e nada duplica)', async () => {
    const ctx = await loginAs(0);
    await expectProblem(await ctx.post('/api/settings/import/mvp', { data: body }), 409);
    const pls: Playlist[] = await (await ctx.get('/api/playlists')).json();
    expect(pls.filter((p) => p.name === 'Tabela track_key')).toHaveLength(1);
  });

  test('formato inválido depois da importação continua 400 ou vira 409 (não 500)', async () => {
    const ctx = await loginAs(0);
    const res = await ctx.post('/api/settings/import/mvp', { data: { ...body, version: 9 } });
    expect([400, 409]).toContain(res.status());
  });
});

test.describe('o que entrou', () => {
  test.beforeEach(() => test.skip(!importou, 'a importação não rodou agora (banco já importado): rode "node scripts/qa-env.mjs up"'));
  test('favoritos da qa_ana: datas do export, um disponível (MP3 do PC pela duração) e um "não está neste aparelho"', async () => {
    const ctx = await loginAs(0);
    const favs: Favorite[] = await (await ctx.get('/api/favorites')).json();
    const corr = favs.find((f) => f.trackKey === sha1('joao teste|correnteza'));
    if (!usado || corr) { // na rodada completa o 15-roots-offline já apagou esse favorito (a exclusão mais nova vale)
      expect(corr, JSON.stringify(favs.map((f) => f.title))).toBeTruthy();
      expect(corr!.addedAt).toMatch(/^2026-11-01T10:00:00(\.000)?Z$/);
      expect(corr!.available).toBe(true);
      expect(corr!.track?.format, 'cópia com 8000 ms: o MP3 do PC (8 s) ganha do FLAC do HD (9 s)').toBe('mp3');
    }
    const ausente = favs.find((f) => f.title === 'Canção Que Não Existe');
    expect(ausente).toMatchObject({ available: false, track: null, artistName: 'Artista Ausente', albumTitle: 'Álbum Ausente', durationMs: 200000 });
    expect(ausente!.trackKey).toBe(sha1('artista ausente|cancao que nao existe'));
    expect(favs.map((f) => f.title), 'nada do qa_fantasma').not.toContain('Remanso');
  });

  test('favoritos da qa_bia: só os dela', async () => {
    const ctx = await loginAs(1);
    const favs: Favorite[] = await (await ctx.get('/api/favorites')).json();
    expect(favs.map((f) => f.title)).toContain('Onda Longa');
    expect(favs.map((f) => f.title)).not.toContain('Canção Que Não Existe');
  });

  test('tabela da track_key: um item por caso, na ordem, com a chave da regra do SPEC', async () => {
    const ctx = await loginAs(0);
    const pl = ((await (await ctx.get('/api/playlists')).json()) as Playlist[]).find((p) => p.name === 'Tabela track_key');
    expect(pl, 'playlist importada').toBeTruthy();
    const full: Playlist = await (await ctx.get(`/api/playlists/${pl!.id}`)).json();
    expect(full.items!.length).toBe(cases.length);
    expect(full.createdAt).toMatch(/^2026-11-05T10:00:00(\.000)?Z$/);
    const positions = full.items!.map((i) => i.position);
    expect(positions, 'position em ordem de bytes').toEqual([...positions].sort((a, b) => (Buffer.from(a) < Buffer.from(b) ? -1 : 1)));
    expect(new Set(positions).size, 'positions únicas').toBe(positions.length);
    cases.forEach((c, i) => {
      const item = full.items![i];
      // a cópia pode vir sem os espaços das pontas (o back apara, como no scanner); o miolo fica igual
      expect.soft(item.title, `${c.id}: ordem/cópia do título`).toBe(c.title.trim());
      expect.soft(item.artistName, `${c.id}: cópia do artista`).toBe(c.artist.trim());
      if (c.ambiguous) {
        if (item.trackKey !== sha1(c.expected)) test.info().annotations.push({ type: 'ambíguo', description: `${c.id}: "${c.artist}" / "${c.title}" → chave ≠ sha1("${c.expected}") (${c.note})` });
      } else {
        expect.soft(item.trackKey, `${c.id}: "${c.artist}" / "${c.title}" → sha1("${c.expected}")`).toBe(sha1(c.expected));
      }
    });
  });

  test('casos da tabela que existem na biblioteca aparecem disponíveis (Correnteza, Ponte, Eco)', async () => {
    const ctx = await loginAs(0);
    const pl = ((await (await ctx.get('/api/playlists')).json()) as Playlist[]).find((p) => p.name === 'Tabela track_key')!;
    const full: Playlist = await (await ctx.get(`/api/playlists/${pl.id}`)).json();
    const live = new Set([sha1('joao teste|correnteza'), sha1('joao teste|correnteza ao vivo'), sha1('simon & garfunkel|ponte sintetica'),
      sha1('simon & garfunkel|ponte sintetica ao vivo'), sha1('banda silencio|eco distante')]);
    for (const item of full.items!) {
      expect.soft(item.available, `${item.artistName} / ${item.title}`).toBe(live.has(item.trackKey));
      if (!item.available) expect.soft(item.track).toBeNull();
    }
  });

  test('playlist da qa_bia: desempate pela duração, item ausente, repetição permitida', async () => {
    const ctx = await loginAs(1);
    const list: Playlist[] = await (await ctx.get('/api/playlists')).json();
    expect(list.map((p) => p.name)).toEqual(expect.arrayContaining(['Domingo de Teste', 'Playlist Vazia']));
    expect(list.map((p) => p.name)).not.toContain('Tabela track_key');
    expect(list.map((p) => p.name)).not.toContain('Não deve entrar');
    const dom = list.find((p) => p.name === 'Domingo de Teste')!;
    expect(dom).toMatchObject({ trackCount: 4, availableCount: 3 });
    const full: Playlist = await (await ctx.get(`/api/playlists/${dom.id}`)).json();
    expect(full.items!.map((i) => i.title)).toEqual(['Ponte Sintética', 'Correnteza', 'Canção Que Não Existe', 'Correnteza']);
    // "Ponte Sintética" (5 s) e "(2015 Remaster)" (7 s) têm a mesma chave; a cópia tem 5000 ms → a de 5 s
    expect(full.items![0].track?.title).toBe('Ponte Sintética');
    expect(full.items![0].track?.durationMs).toBeLessThan(6000);
    expect(full.items![2]).toMatchObject({ available: false, track: null });
    expect(full.items![1].id).not.toBe(full.items![3].id);
    const vazia = list.find((p) => p.name === 'Playlist Vazia')!;
    expect(vazia).toMatchObject({ trackCount: 0, availableCount: 0, durationMs: 0, coverUrls: [] });
  });

  test('histórico: plays com playedMs e startedAt do export; o ausente aparece indisponível', async () => {
    const ana = await loginAs(0);
    const recent: (Resolved & { playedAt: string; source: string })[] = await (await ana.get('/api/plays/recent?limit=100')).json();
    // Correnteza pode ter play mais novo de outro teste (uma entrada por chave, a mais recente): só a presença.
    expect(recent.map((r) => r.trackKey), JSON.stringify(recent.map((r) => [r.title, r.playedAt]))).toContain(sha1('joao teste|correnteza'));
    const ausente = recent.find((r) => r.title === 'Canção Que Não Existe');
    expect(ausente).toMatchObject({ available: false, track: null, source: 'search' });
    expect(ausente!.playedAt).toMatch(/^2026-11-10T20:03:00(\.000)?Z$/);
    const bia = await loginAs(1);
    const rb: (Resolved & { playedAt: string })[] = await (await bia.get('/api/plays/recent?limit=100')).json();
    expect(rb.map((r) => r.title)).toContain('Onda Longa');
    expect(rb.map((r) => r.title)).not.toContain('Canção Que Não Existe');
  });
});
