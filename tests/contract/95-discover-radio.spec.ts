// Etapa 1.5 (contrato §3.10 com o ajuste de 0411098; main @ 86ddb2a): GET /api/discover/home e POST /api/radio/next.
// Roda numa API extra (porta 8083) com a biblioteca do Descobrir (fixtures/library-discover: 170 faixas, gêneros
// e anos variados) e dois perfis novos; uma segunda (8084) sem nenhuma pasta, para a biblioteca vazia.
// Decisões do Dev Back que o teste segue (TL, 2026-12-20): sementes nunca voltam; puladas 2+ vezes em 30 dias só
// entram se não sobrar outra; teto do artista das sementes = floor(limit × 0,3); variedade só afrouxa sem outra opção;
// decade negativa e chaves nulas → 400.
// Ajuste 0411098: gênero não divide em "/"; pontos base 0,25 e mesmo gênero +3; até 3 faixas de qualquer outro artista.
import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { REMOTE, expectProblem, type Track } from '../support/api';
import {
  decadeOf, discoverManifest, discoverTracks, fold, genreKeys, startDiscoverApi, type DiscoverApi, type Home,
} from '../support/discover';

test.describe.configure({ mode: 'serial' });

let api: DiscoverApi;
let empty: DiscoverApi;
let ana: APIRequestContext;
let bia: APIRequestContext;
let tracks: Track[];
const byKey = new Map<string, Track>();

test.beforeAll(async () => {
  test.setTimeout(300_000);
  api = await startDiscoverApi('discover', 8083);
  empty = await startDiscoverApi('discover-vazia', 8084, null);
  ana = await api.login(0);
  bia = await api.login(1);
  tracks = await discoverTracks(ana);
  for (const t of tracks) byKey.set(t.trackKey, t);
});

test.afterAll(async () => {
  await ana?.dispose();
  await bia?.dispose();
  api?.stop();
  empty?.stop();
});

const home = async (ctx: APIRequestContext): Promise<Home> => {
  const res = await ctx.get('/api/discover/home');
  expect(res.status(), await res.text()).toBe(200);
  return res.json();
};
const radio = (ctx: APIRequestContext, body: unknown) => ctx.post('/api/radio/next', { data: body as object });
async function radioOk(ctx: APIRequestContext, body: unknown): Promise<Track[]> {
  const res = await radio(ctx, body);
  expect(res.status(), `radio/next ${JSON.stringify(body).slice(0, 200)} → ${await res.text()}`).toBe(200);
  return res.json();
}
const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** Oráculo: gêneros e décadas esperados, calculados do manifest com a regra do contrato. */
function oracle() {
  const genres = new Map<string, { count: number; spellings: Map<string, number>; albums: Set<string> }>();
  const decades = new Map<number, { count: number; albums: Set<string> }>();
  for (const t of discoverManifest.tracks) {
    const parts = t.genre.split(/[;,]/).map((p) => p.trim()).filter((p) => genreKeys(p).length);
    for (const p of new Map(parts.map((x) => [fold(x), x])).values()) {
      const g = genres.get(fold(p)) ?? { count: 0, spellings: new Map(), albums: new Set() };
      g.count++;
      g.spellings.set(p, (g.spellings.get(p) ?? 0) + 1);
      g.albums.add(t.album);
      genres.set(fold(p), g);
    }
    const d = decadeOf(t.year);
    if (d != null) {
      const x = decades.get(d) ?? { count: 0, albums: new Set() };
      x.count++;
      x.albums.add(t.album);
      decades.set(d, x);
    }
  }
  const named = [...genres.entries()].filter(([, g]) => g.count >= 10).map(([key, g]) => ({
    key, count: g.count, albums: g.albums,
    name: [...g.spellings.entries()].sort((a, b) => b[1] - a[1])[0][0],
  })).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return {
    genres: named.slice(0, 8),
    allQualified: named,
    decades: [...decades.entries()].filter(([, d]) => d.count >= 10).sort((a, b) => a[0] - b[0])
      .map(([decade, d]) => ({ decade, count: d.count, albums: d.albums })),
    decadeCounts: decades,
  };
}
const artistRun = (list: Track[], lastSeedArtist?: number) => {
  const ids = [...(lastSeedArtist != null ? [lastSeedArtist] : []), ...list.map((t) => t.artist.id)];
  return ids.findIndex((id, i) => i > 0 && ids[i - 1] === id);
};

// ---------------------------------------------------------------------------
// GET /api/discover/home
// ---------------------------------------------------------------------------

test.describe('GET /api/discover/home', () => {
  test('sem sessão → 401 (home e radio)', async () => {
    const ctx = await request.newContext({ baseURL: api.url });
    await expectProblem(await ctx.get('/api/discover/home'), 401);
    await expectProblem(await ctx.post('/api/radio/next', { data: {} }), 401);
    await ctx.dispose();
  });

  test('formato: date (data local do PC), featured, genres, decades, rediscover', async () => {
    const h = await home(ana);
    expect(Object.keys(h).sort()).toEqual(['date', 'decades', 'featured', 'genres', 'rediscover']);
    expect(h.date).toBe(localDate());
    const album = { id: expect.any(Number), title: expect.any(String), artist: { id: expect.any(Number), name: expect.any(String) },
      trackCount: expect.any(Number), durationMs: expect.any(Number) };
    expect(h.featured).toMatchObject(album);
    for (const g of h.genres) {
      expect(g).toMatchObject({ name: expect.any(String), trackCount: expect.any(Number), albums: expect.any(Array) });
      for (const a of g.albums) expect(a).toMatchObject(album);
    }
    for (const d of h.decades) expect(d).toMatchObject({ decade: expect.any(Number), trackCount: expect.any(Number), albums: expect.any(Array) });
    for (const a of h.rediscover) expect(a).toMatchObject(album);
  });

  test('gêneros: no máximo 8, cada um com ≥ 10 faixas, do maior para o menor (empate pelo nome)', async () => {
    const h = await home(ana);
    const o = oracle();
    expect(o.allQualified.length, 'a fixture tem mais de 8 gêneros com ≥ 10 faixas').toBeGreaterThan(8);
    expect(h.genres.map((g) => [g.name, g.trackCount])).toEqual(o.genres.map((g) => [g.name, g.count]));
    expect(h.genres.slice(0, 2).map((g) => g.name), 'Pop e Rock empatam com 26: desempate pelo nome').toEqual(['Pop', 'Rock']);
    for (const g of h.genres) expect(g.trackCount).toBeGreaterThanOrEqual(10);
  });

  test('gêneros normalizados: "Rock"/"rock"/"Róck" = um só; "Jazz; Blues / Soul" dividido no ";"; "(17)", "1990" e partes vazias ignorados', async () => {
    const h = await home(ana);
    const names = h.genres.map((g) => g.name);
    expect(names.filter((n) => fold(n) === 'rock'), 'um gênero só, com a grafia mais comum').toEqual(['Rock']);
    expect(h.genres.find((g) => g.name === 'Jazz')?.trackCount, 'Jazz = 9 faixas + 4 do álbum "Jazz; Blues / Soul"').toBe(13);
    expect(h.genres.find((g) => g.name === 'Samba')?.trackCount, '"Samba;;" conta como Samba').toBe(15);
    for (const n of names) expect(n, 'nome sem código ID3 nem número').not.toMatch(/^[\d\s()[\]]*$/);
    for (const n of names) expect(n, 'nome sem separador').not.toMatch(/[;,]/);
    expect(names, '"Rap/Hip Hop" (10 faixas) é o 9º: fica de fora pelo teto de 8').not.toContain('Rap/Hip Hop');
    for (const n of ['Rap', 'Hip Hop', 'Blues', 'Soul']) expect(names, `"/" não divide: sem "${n}" solto`).not.toContain(n);
  });

  test('álbuns das linhas: até 12, sem repetir, e só álbuns com faixa do gênero/década', async () => {
    const h = await home(ana);
    const o = oracle();
    for (const g of h.genres) {
      const want = o.genres.find((x) => x.name === g.name)!;
      expect(g.albums.length, `${g.name}: até 12 álbuns`).toBe(Math.min(12, want.albums.size));
      expect(new Set(g.albums.map((a) => a.id)).size, `${g.name}: álbuns repetidos`).toBe(g.albums.length);
      for (const a of g.albums) expect(want.albums.has(a.title), `${a.title} não tem faixa de ${g.name}`).toBe(true);
    }
    expect(h.genres.find((g) => g.name === 'Rock')!.albums.length, 'Rock tem 13 álbuns: corta em 12').toBe(12);
    for (const d of h.decades) {
      const want = o.decades.find((x) => x.decade === d.decade)!;
      expect(d.albums.length, `${d.decade}: até 12 álbuns`).toBe(Math.min(12, want.albums.size));
      for (const a of d.albums) expect(want.albums.has(a.title), `${a.title} não é da década ${d.decade}`).toBe(true);
    }
  });

  test('décadas: só com ≥ 10 faixas, da mais antiga para a mais nova; anos fora de 1900..ano+1 sem década', async () => {
    const h = await home(ana);
    const o = oracle();
    expect(h.decades.map((d) => [d.decade, d.trackCount])).toEqual(o.decades.map((d) => [d.decade, d.count]));
    const list = h.decades.map((d) => d.decade);
    expect(o.decadeCounts.get(1960)?.count, 'a fixture tem 9 faixas dos anos 60').toBe(9);
    expect(list, 'anos 60 com 9 faixas ficam de fora').not.toContain(1960);
    expect(list, 'anos 70 com exatamente 10 entram').toContain(1970);
    expect(list, '1899 → sem década').not.toContain(1890);
    expect(list, '2099 → sem década').not.toContain(2090);
  });

  test('featured: álbum com capa (perfil sem plays) e fora do Redescubra; Redescubra até 12 sem repetir', async () => {
    const h = await home(ana);
    expect(h.featured, 'biblioteca com álbuns → featured').not.toBeNull();
    expect(h.featured!.coverUrl, 'há álbuns com capa e nada tocado: o destaque tem capa').not.toBeNull();
    expect(h.rediscover.length).toBe(12);
    expect(new Set(h.rediscover.map((a) => a.id)).size).toBe(h.rediscover.length);
    expect(h.rediscover.map((a) => a.id), 'o destaque não se repete no Redescubra').not.toContain(h.featured!.id);
  });

  test('mesmo perfil e mesmo dia → mesma resposta; outro perfil → outro sorteio', async () => {
    const a1 = await home(ana);
    const a2 = await home(ana);
    const anaOther = await api.login(0);
    const a3 = await home(anaOther);
    await anaOther.dispose();
    expect(a2, 'duas chamadas seguidas').toEqual(a1);
    expect(a3, 'outra sessão do mesmo perfil').toEqual(a1);
    const b = await home(bia);
    expect(b.date).toBe(a1.date);
    expect(b.genres.map((g) => [g.name, g.trackCount]), 'gêneros e contagens são da biblioteca').toEqual(a1.genres.map((g) => [g.name, g.trackCount]));
    const draw = (x: Home) => JSON.stringify([x.featured?.id, x.rediscover.map((r) => r.id), x.genres.map((g) => g.albums.map((r) => r.id))]);
    expect(draw(b), 'perfis diferentes veem sorteios diferentes').not.toBe(draw(a1));
  });

  test('pelo Tailscale (remoto) também responde, igual ao local', async () => {
    const remote = await api.login(1, REMOTE);
    const r = await home(remote);
    await remote.dispose();
    expect(r).toEqual(await home(bia));
  });

  test('biblioteca vazia → listas [] e featured null (nunca erro)', async () => {
    const ctx = await empty.login(0);
    const h = await home(ctx);
    expect(h).toEqual({ date: localDate(), featured: null, genres: [], decades: [], rediscover: [] });
    expect(await radioOk(ctx, {})).toEqual([]);
    expect(await radioOk(ctx, { genre: 'Rock', decade: 1980, limit: 50 })).toEqual([]);
    await ctx.dispose();
  });
});

// ---------------------------------------------------------------------------
// POST /api/radio/next
// ---------------------------------------------------------------------------

test.describe('POST /api/radio/next', () => {
  const keys = () => tracks.map((t) => t.trackKey);

  test('400 fora dos limites: 6 sementes, 501 exclusões, limit 0/51, decade não múltiplo de 10 ou negativa, chave nula', async () => {
    const k = keys();
    const cases: [string, unknown, string][] = [
      ['6 sementes', { seedTrackKeys: k.slice(0, 6) }, 'seedTrackKeys'],
      ['501 exclusões', { excludeTrackKeys: Array.from({ length: 501 }, (_, i) => `x${i}`) }, 'excludeTrackKeys'],
      ['limit 0', { limit: 0 }, 'limit'],
      ['limit 51', { limit: 51 }, 'limit'],
      ['limit -1', { limit: -1 }, 'limit'],
      ['decade 1985', { decade: 1985 }, 'decade'],
      ['decade -10', { decade: -10 }, 'decade'],
      ['semente nula', { seedTrackKeys: [null] }, 'seedTrackKeys'],
      ['exclusão nula', { excludeTrackKeys: [k[0], null] }, ''],
    ];
    for (const [label, body, field] of cases) {
      const res = await radio(ana, body);
      const err = await expectProblem(res, 400);
      if (field) expect(Object.keys(err.errors ?? {}), `${label}: errors por campo`).toContain(field);
    }
  });

  test('nos limites → 200: 5 sementes, 500 exclusões, limit 1 e 50, decade 1980', async () => {
    const k = keys();
    expect((await radioOk(ana, { seedTrackKeys: k.slice(0, 5), limit: 1 })).length).toBe(1);
    expect((await radioOk(ana, { excludeTrackKeys: Array.from({ length: 500 }, (_, i) => `x${i}`), limit: 50 })).length).toBe(50);
    expect((await radioOk(ana, { decade: 1980, limit: 5 })).length).toBe(5);
  });

  test('sem corpo / corpo vazio → padrão: 20 faixas da biblioteca toda, sem repetir', async () => {
    const a = await radioOk(ana, {});
    expect(a.length).toBe(20);
    expect(new Set(a.map((t) => t.trackKey)).size).toBe(20);
    const res = await ana.post('/api/radio/next', { headers: { 'Content-Type': 'application/json' } });
    expect([200, 400], `sem corpo: ${res.status()}`).toContain(res.status());
    if (res.status() === 200) expect((await res.json()).length).toBe(20);
  });

  test('formato TrackDto e nenhuma faixa repetida (limit 50, várias chamadas)', async () => {
    for (let i = 0; i < 5; i++) {
      const list = await radioOk(ana, { seedTrackKeys: [tracks[i * 7].trackKey], limit: 50 });
      expect(list.length).toBe(50);
      expect(new Set(list.map((t) => t.trackKey)).size, 'trackKey repetida').toBe(50);
      expect(new Set(list.map((t) => t.id)).size, 'id repetido').toBe(50);
      for (const t of list) expect(byKey.has(t.trackKey), `faixa desconhecida ${t.title}`).toBe(true);
      expect(list[0]).toMatchObject({ id: expect.any(Number), trackKey: expect.any(String), title: expect.any(String),
        artist: { id: expect.any(Number), name: expect.any(String) }, streamUrl: expect.any(String) });
    }
  });

  test('excluídas e sementes nunca voltam', async () => {
    const k = keys();
    const exclude = k.filter((_, i) => i % 3 === 0); // 54 faixas
    const seeds = k.filter((_, i) => i % 3 === 1).slice(0, 5);
    for (let i = 0; i < 8; i++) {
      const list = await radioOk(ana, { seedTrackKeys: seeds, excludeTrackKeys: exclude, limit: 50 });
      for (const t of list) {
        expect(exclude, `excluída voltou: ${t.title}`).not.toContain(t.trackKey);
        expect(seeds, `semente voltou: ${t.title}`).not.toContain(t.trackKey);
      }
    }
  });

  test('tudo excluído → [] ; sementes desconhecidas são ignoradas', async () => {
    const rock = tracks.filter((t) => genreKeys(t.genre).includes('rock')).map((t) => t.trackKey);
    expect(await radioOk(ana, { genre: 'Rock', excludeTrackKeys: rock, limit: 50 })).toEqual([]);
    const unknown = await radioOk(ana, { seedTrackKeys: ['0'.repeat(40), 'nao-existe'], limit: 10 });
    expect(unknown.length, 'semente desconhecida não derruba a rádio').toBe(10);
  });

  test('filtro de gênero: só faixas do gênero (comparado sem caixa/acento), e todas elas', async () => {
    for (const [genre, key] of [['rock', 'rock'], ['FORRO', 'forro'], ['Jazz', 'jazz'], ['Blues', 'blues'], ['rap/hip hop', 'rap/hip hop'], ['Blues / Soul', 'blues / soul']]) {
      const want = tracks.filter((t) => genreKeys(t.genre).includes(key));
      const list = await radioOk(ana, { genre, limit: 50 });
      for (const t of list) expect(genreKeys(t.genre), `${genre}: ${t.title} (${t.genre})`).toContain(key);
      expect(list.length, `${genre}: limit 50 traz todas as ${want.length}`).toBe(want.length);
    }
    expect(await radioOk(ana, { genre: 'Gênero Que Não Existe' }), 'gênero sem faixas → []').toEqual([]);
    // "/" não divide (0411098): "Rap" sozinho não é gênero; "Blues" não pega o álbum "Jazz; Blues / Soul"
    expect(await radioOk(ana, { genre: 'Rap', limit: 50 }), '"Rap" ≠ "Rap/Hip Hop"').toEqual([]);
    expect(await radioOk(ana, { genre: 'Hip Hop', limit: 50 })).toEqual([]);
    expect((await radioOk(ana, { genre: 'Blues', limit: 50 })).length, 'Blues = só os 2 álbuns de Blues').toBe(6);
  });

  test('filtro de década (e década + gênero): só faixas da década', async () => {
    const want70 = tracks.filter((t) => decadeOf(t.year) === 1970);
    const l70 = await radioOk(ana, { decade: 1970, limit: 50 });
    expect(l70.map((t) => t.trackKey).sort()).toEqual(want70.map((t) => t.trackKey).sort());
    const l80 = await radioOk(ana, { decade: 1980, limit: 50 });
    for (const t of l80) expect(decadeOf(t.year), `${t.title} (${t.year})`).toBe(1980);
    const both = await radioOk(ana, { decade: 1990, genre: 'Rock', limit: 50 });
    const wantBoth = tracks.filter((t) => decadeOf(t.year) === 1990 && genreKeys(t.genre).includes('rock'));
    expect(both.map((t) => t.trackKey).sort()).toEqual(wantBoth.map((t) => t.trackKey).sort());
    expect(await radioOk(ana, { decade: 1890, limit: 50 }), '1899 não tem década').toEqual([]);
    expect(await radioOk(ana, { decade: 2090, limit: 50 }), '2099 não tem década').toEqual([]);
  });

  test('variedade: nunca o mesmo artista duas vezes seguidas (contando a última semente)', async () => {
    const dom = tracks.filter((t) => t.artist.name === 'Dona Dominante');
    for (let i = 0; i < 10; i++) {
      const seed = dom[i];
      const list = await radioOk(ana, { seedTrackKeys: [seed.trackKey], limit: 50 });
      const at = artistRun(list, seed.artist.id);
      expect(at, `artista repetido em seguida na posição ${at}: ${list.map((t) => t.artist.name).join(' > ')}`).toBe(-1);
    }
    for (let i = 0; i < 5; i++) {
      const list = await radioOk(ana, { limit: 50 }); // "Tocar tudo no aleatório"
      expect(artistRun(list), 'aleatório geral também varia o artista').toBe(-1);
    }
  });

  test('variedade: no máximo floor(limit × 0,3) faixas do artista das sementes', async () => {
    const dom = tracks.filter((t) => t.artist.name === 'Dona Dominante');
    expect(dom.length).toBe(20);
    for (const limit of [10, 20, 50]) {
      for (let i = 0; i < 6; i++) {
        const seeds = dom.slice(i, i + 3).map((t) => t.trackKey);
        const list = await radioOk(ana, { seedTrackKeys: seeds, limit });
        const same = list.filter((t) => t.artist.name === 'Dona Dominante').length;
        expect(same, `limit ${limit}: ${same} da Dona Dominante`).toBeLessThanOrEqual(Math.floor(limit * 0.3));
      }
    }
    // com sementes do artista (+3) ela costuma bater no teto: confirma que a pontuação puxa o artista
    const many = await radioOk(ana, { seedTrackKeys: dom.slice(0, 5).map((t) => t.trackKey), limit: 20 });
    expect.soft(many.filter((t) => t.artist.name === 'Dona Dominante').length, 'peso do mesmo artista').toBeGreaterThan(0);
  });

  test('variedade (0411098): no máximo 3 faixas de qualquer outro artista por resposta', async () => {
    const perArtist = (list: Track[], skip?: string) => {
      const n = new Map<string, number>();
      for (const t of list) if (t.artist.name !== skip) n.set(t.artist.name, (n.get(t.artist.name) ?? 0) + 1);
      return [...n.entries()].filter(([, c]) => c > 3);
    };
    // "Tocar tudo no aleatório": sem sementes todo artista é "outro"; a Dona Dominante (20 de 170) daria ~6 em 50
    for (let i = 0; i < 6; i++) {
      const list = await radioOk(ana, { limit: 50 });
      expect(perArtist(list), `aleatório geral, rodada ${i + 1}`).toEqual([]);
    }
    // com sementes de MPB: a Dona (Pop, +1 de década) e o Grupo Mistura 01 (4 faixas) não passam de 3
    const mpb = tracks.filter((t) => t.album.title === 'Disco MPB 02').map((t) => t.trackKey);
    for (let i = 0; i < 6; i++) {
      const list = await radioOk(ana, { seedTrackKeys: mpb, limit: 50 });
      expect(perArtist(list, 'Grupo MPB 02'), `sementes MPB, rodada ${i + 1}`).toEqual([]);
    }
    // com sementes da Dona: ela segue o teto de 30%, os outros o de 3
    const dom = tracks.filter((t) => t.artist.name === 'Dona Dominante').slice(0, 3).map((t) => t.trackKey);
    const list = await radioOk(ana, { seedTrackKeys: dom, limit: 50 });
    expect(perArtist(list, 'Dona Dominante')).toEqual([]);
  });

  test('pontos (0411098): base 0,25 e mesmo gênero +3 → o gênero das sementes domina as sugestões', async () => {
    // Estatístico. Sementes = as 3 faixas do "Disco MPB 04" (2003); sobram 15 de MPB em 167.
    // Simulação com o manifest (20 rodadas de 20): regra nova ≈ 38% de MPB (pior caso 31%); regra antiga
    // (base 1, gênero +2) ≈ 19% (melhor caso 25%). Corte em 29% separa as duas.
    const seeds = tracks.filter((t) => t.album.title === 'Disco MPB 04').map((t) => t.trackKey);
    expect(seeds.length).toBe(3);
    let same = 0;
    let total = 0;
    for (let i = 0; i < 20; i++) {
      const list = await radioOk(ana, { seedTrackKeys: seeds, limit: 20 });
      total += list.length;
      same += list.filter((t) => genreKeys(t.genre).includes('mpb')).length;
    }
    expect(same / total, `${same} de ${total} sugestões são MPB`).toBeGreaterThanOrEqual(0.29);
  });

  test('faixa pulada 2 vezes (30 dias) é evitada; só volta quando não sobra outra', async () => {
    const funk = tracks.filter((t) => genreKeys(t.genre).includes('funk'));
    expect(funk.length).toBe(11);
    const skipped = funk[4];
    const once = funk[5];
    const play = (t: Track, playedMs: number) => bia.post('/api/plays', { data: { trackId: t.id, source: 'queue', playedMs } });
    for (let i = 0; i < 2; i++) expect((await play(skipped, 300)).status()).toBe(201); // 300 ms de 2 s: pulou
    expect((await play(once, 300)).status()).toBe(201); // pulada 1 vez só: continua normal
    let sawOnce = false;
    for (let i = 0; i < 15; i++) {
      const list = await radioOk(bia, { genre: 'Funk', limit: 5 });
      expect(list.map((t) => t.trackKey), `pulada 2× voltou com outras sobrando (rodada ${i + 1})`).not.toContain(skipped.trackKey);
      sawOnce ||= list.some((t) => t.trackKey === once.trackKey);
    }
    expect.soft(sawOnce, 'pulada só 1 vez continua aparecendo').toBe(true);
    const all = await radioOk(bia, { genre: 'Funk', limit: 50 });
    expect(all.length, 'sem outra opção, a pulada entra').toBe(11);
    expect(all[all.length - 1].trackKey, 'a pulada vem por último').toBe(skipped.trackKey);
    // Para a Ana (outro perfil) a faixa não é "pulada"
    const ana50 = await radioOk(ana, { genre: 'Funk', limit: 50 });
    expect(ana50.map((t) => t.trackKey)).toContain(skipped.trackKey);
  });

  test('pela rede do Tailscale (remoto) a rádio também responde', async () => {
    const remote = await api.login(1, REMOTE);
    const list = await radioOk(remote, { genre: 'MPB', limit: 5 });
    expect(list.length).toBe(5);
    await remote.dispose();
  });
});

// ---------------------------------------------------------------------------
// Depois de tocar: o destaque evita o que foi tocado há menos de 30 dias e o Redescubra, há menos de 90.
// (Fica por último porque grava plays da Ana.)
// ---------------------------------------------------------------------------

test('depois de tocar o destaque: no mesmo dia o destaque muda e o álbum sai do Redescubra', async () => {
  const before = await home(ana);
  const featured = before.featured!;
  const albumTracks = tracks.filter((t) => t.album.id === featured.id);
  expect(albumTracks.length).toBeGreaterThan(0);
  for (const t of albumTracks) {
    expect((await ana.post('/api/plays', { data: { trackId: t.id, source: 'album', playedMs: 2000 } })).status()).toBe(201);
  }
  const after = await home(ana);
  expect(after.featured?.id, 'álbum tocado agora não é o destaque').not.toBe(featured.id);
  expect(after.featured?.coverUrl, 'continua preferindo álbum com capa').not.toBeNull();
  expect(after.rediscover.map((a) => a.id), 'tocado há menos de 90 dias não entra no Redescubra').not.toContain(featured.id);
});
