// Contrato §3.3 busca. Critério de pronto: "joao" acha "João"; "Coreteza" acha "Correnteza".
// v2: mesmas regras do MVP, agora com FTS5 no SQLite e as duas pastas (PC + HD externo) online.
import { expect, test } from '@playwright/test';
import { ensureScanned, loginAs } from '../support/api';
import { manifest } from '../support/env';

type SearchResult = {
  artists: { name: string }[];
  albums: { title: string; artist: { name: string } }[];
  tracks: { title: string; artist: { name: string }; album: { title: string } }[];
};

test.beforeAll(async () => { await ensureScanned(await loginAs(0)); });

async function search(q: string, extra = ''): Promise<SearchResult> {
  const ctx = await loginAs(0);
  const res = await ctx.get(`/api/search?q=${encodeURIComponent(q)}${extra}`);
  expect(res.status(), `q=${q}: ${await res.text()}`).toBe(200);
  return res.json();
}

test('critério: "joao" acha o artista "João Teste" (sem acento, minúsculo)', async () => {
  const r = await search('joao');
  expect(r.artists[0]?.name).toBe('João Teste');
});

test('critério: "Coreteza" (erro de digitação) acha a faixa "Correnteza"', async () => {
  const r = await search('Coreteza');
  expect(r.tracks.map((t) => t.title)).toContain('Correnteza');
  expect(r.tracks[0]?.title).toBe('Correnteza');
});

test('prefixo: "dja" acha "Djanira Sintética" (busca enquanto digita)', async () => {
  const r = await search('dja');
  expect(r.artists.map((a) => a.name)).toContain('Djanira Sintética');
});

test('acento e caixa nos dois sentidos', async () => {
  expect((await search('JOÃO')).artists[0]?.name).toBe('João Teste');
  expect((await search('mare alta')).tracks.map((t) => t.title)).toContain('Maré Alta');
  expect((await search('aguas de teste')).albums.map((a) => a.title)).toContain('Águas de Teste');
  expect((await search('silencio')).artists.map((a) => a.name)).toContain('Banda Silêncio');
});

test('busca em álbuns e caracteres especiais ("100%", "[")', async () => {
  expect((await search('100% ondas')).albums.map((a) => a.title)).toContain('100% Ondas');
  const odd = await search('%_[\'"\\');
  expect(odd).toHaveProperty('tracks'); // não quebra (sem 500, sem curinga de LIKE)
});

test('q vazio ou só espaços → 200 com listas vazias', async () => {
  for (const q of ['', '   ']) {
    expect(await search(q)).toEqual({ artists: [], albums: [], tracks: [] });
  }
  const ctx = await loginAs(0);
  const res = await ctx.get('/api/search');
  expect([200, 400]).toContain(res.status());
});

test('limit por grupo (padrão 10, máximo 50)', async () => {
  const r = await search('a', '&limit=2');
  expect(r.tracks.length).toBeLessThanOrEqual(2);
  expect(r.artists.length).toBeLessThanOrEqual(2);
  const ctx = await loginAs(0);
  const big = await ctx.get('/api/search?q=a&limit=500');
  expect([200, 400]).toContain(big.status());
  if (big.status() === 200) expect((await big.json()).tracks.length).toBeLessThanOrEqual(50);
});

test('termo sem relação não traz lixo', async () => {
  const r = await search('xylofonezzz');
  expect(r.tracks).toHaveLength(0);
  expect(r.artists).toHaveLength(0);
});

// Regra nova do contrato §3.3 (main 9ca9740, relato do Francisco: "iron maiden" trazia o artista e as abas
// Músicas e Álbuns vazias). Álbuns: título OU artista do álbum. Faixas: título OU artista OU título do álbum.
// Título pesa 1.0, artista/álbum 0.6; empate: artista, álbum, disco, faixa.
type M = (typeof manifest.tracks)[number];
const inAlbumOrder = (pick: (t: M) => boolean) => manifest.tracks.filter(pick)
  .sort((a, b) => (a.discNo ?? 1) - (b.discNo ?? 1) || (a.trackNo ?? 0) - (b.trackNo ?? 0)).map((t) => t.title);
/** Com duas pastas, um artista tem faixas em mais de um álbum: confere a ordem dentro de cada álbum. */
function expectAlbumOrder(got: SearchResult['tracks'], pick: (t: M) => boolean, label: string) {
  const albums = [...new Set(manifest.tracks.filter(pick).map((t) => t.album))];
  for (const album of albums) {
    const mine = got.filter((t) => t.album.title === album).map((t) => t.title);
    expect(mine, `${label}: faixas de "${album}" na ordem do álbum (${JSON.stringify(got.map((t) => t.title))})`)
      .toEqual(inAlbumOrder((t) => pick(t) && t.album === album));
  }
}

test.describe('busca pelo artista e pelo álbum (§3.3, regra nova)', () => {
  for (const [q, artist, album] of [
    ['joao teste', 'João Teste', 'Águas de Teste'],
    ['Djanira Sintética', 'Djanira Sintética', '100% Ondas'],
    ['banda silencio', 'Banda Silêncio', 'Sem Capa'],
    ['simon & garfunkel', 'Simon & Garfunkel', 'Ponte de Teste'],
  ] as const) {
    test(`"${q}" traz as faixas e os álbuns de ${artist}`, async () => {
      const r = await search(q, '&limit=50');
      expect(r.artists.map((a) => a.name), 'aba Artistas').toContain(artist);
      expect(r.albums.map((a) => a.title), 'aba Álbuns (artista do álbum)').toContain(album);
      const mine = r.tracks.filter((t) => t.artist.name === artist);
      // todas as faixas do artista (das duas pastas), na ordem de cada álbum (disco, faixa)
      expect(mine.map((t) => t.title).sort(), 'aba Músicas').toEqual(inAlbumOrder((t) => t.artist === artist).sort());
      expectAlbumOrder(mine, (t) => t.artist === artist, 'aba Músicas');
    });
  }

  test('"joao" (só o primeiro nome, sem acento) também traz as faixas e os álbuns das duas pastas', async () => {
    const r = await search('joao', '&limit=50');
    expect(r.albums.map((a) => a.title)).toEqual(expect.arrayContaining(['Águas de Teste', 'Águas de Teste - Edição HD']));
    const mine = r.tracks.filter((t) => t.artist.name === 'João Teste');
    expect(mine.map((t) => t.title).sort()).toEqual(inAlbumOrder((t) => t.artist === 'João Teste').sort());
    expectAlbumOrder(mine, (t) => t.artist === 'João Teste', '"joao"');
  });

  for (const [q, album] of [
    ['aguas de teste', 'Águas de Teste'], ['100% ondas', '100% Ondas'], ['sem capa', 'Sem Capa'],
    ['edicao hd', 'Águas de Teste - Edição HD'], ['encontros de teste', 'Encontros de Teste'],
  ] as const) {
    test(`título do álbum "${q}" traz as faixas dele`, async () => {
      const r = await search(q, '&limit=50');
      const got = r.tracks.filter((t) => t.album.title === album).map((t) => t.title);
      expect(new Set(got), `faixas de ${album} (${JSON.stringify(got)})`).toEqual(new Set(inAlbumOrder((t) => t.album === album)));
      expect(got, 'sem repetir faixa').toHaveLength(new Set(got).size);
    });
  }

  test('empate desempata por artista, depois disco e faixa ("sem capa": Banda Silêncio antes da Convidada Especial)', async () => {
    const r = await search('sem capa', '&limit=50');
    const got = r.tracks.filter((t) => t.album.title === 'Sem Capa').map((t) => t.title);
    expect(got).toEqual([...inAlbumOrder((t) => t.album === 'Sem Capa' && t.artist === 'Banda Silêncio'), 'Participação']);
  });

  test('"Coreteza" continua achando "Correnteza" em 1º (as duas cópias antes do "Ao Vivo")', async () => {
    const r = await search('Coreteza', '&limit=50');
    expect(r.tracks[0]?.title).toBe('Correnteza');
    const titles = r.tracks.map((t) => t.title);
    const live = titles.indexOf('Correnteza (Ao Vivo)');
    if (live >= 0) expect.soft(titles.lastIndexOf('Correnteza'), 'estúdio antes do ao vivo').toBeLessThan(live);
  });

  test('casar pelo título vem antes de casar só pelo artista ("djanira")', async () => {
    // fixture "Djanira" é da Banda Silêncio: casa pelo título; as da Djanira Sintética casam pelo artista
    const r = await search('djanira', '&limit=50');
    const titles = r.tracks.map((t) => `${t.title} (${t.artist.name})`);
    expect(titles[0], JSON.stringify(titles)).toBe('Djanira (Banda Silêncio)');
    expectAlbumOrder(r.tracks.slice(1).filter((t) => t.artist.name === 'Djanira Sintética'),
      (t) => t.artist === 'Djanira Sintética', 'depois, as da Djanira Sintética');
    expect(r.tracks.slice(1).filter((t) => t.artist.name === 'Djanira Sintética')).toHaveLength(
      manifest.tracks.filter((t) => t.artist === 'Djanira Sintética').length);
    expect(r.albums.map((a) => a.title)).toContain('100% Ondas');
    expect(r.artists[0]?.name).toBe('Djanira Sintética');
  });

  test('título exato vem antes do mesmo artista ("maresia" → Maresia em 1º)', async () => {
    const r = await search('maresia', '&limit=50');
    expect(r.tracks[0]?.title).toBe('Maresia');
  });
});

test.describe('títulos com sufixo (HD externo)', () => {
  test('"ponte sintetica" acha original, remaster e ao vivo', async () => {
    const r = await search('ponte sintetica', '&limit=50');
    expect(r.tracks.map((t) => t.title)).toEqual(expect.arrayContaining([
      'Ponte Sintética', 'Ponte Sintética (2015 Remaster)', 'Ponte Sintética - Ao Vivo',
    ]));
  });

  test('"remastered" e "feat" acham pelo título', async () => {
    expect((await search('remastered', '&limit=50')).tracks.map((t) => t.title))
      .toEqual(expect.arrayContaining(['Maré Alta - Remastered 2011', 'Silêncio de Teste - Remastered 2011']));
    expect((await search('feira de teste')).tracks.map((t) => t.title)).toContain('Feira de Teste (feat. Convidada Especial)');
  });

  test('"simon" (prefixo) acha "Simon & Garfunkel"', async () => {
    expect((await search('simon')).artists.map((a) => a.name)).toContain('Simon & Garfunkel');
  });
});
