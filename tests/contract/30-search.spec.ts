// Contrato §3.3 busca. Critério de pronto: "joao" acha "João"; "Coreteza" acha "Correnteza".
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
const inAlbumOrder = (pick: (t: (typeof manifest.tracks)[number]) => boolean) => manifest.tracks.filter(pick)
  .sort((a, b) => (a.discNo ?? 1) - (b.discNo ?? 1) || (a.trackNo ?? 0) - (b.trackNo ?? 0)).map((t) => t.title);

test.describe('busca pelo artista e pelo álbum (§3.3, regra nova)', () => {
  for (const [q, artist, album] of [
    ['joao teste', 'João Teste', 'Águas de Teste'],
    ['Djanira Sintética', 'Djanira Sintética', '100% Ondas'],
    ['banda silencio', 'Banda Silêncio', 'Sem Capa'],
  ] as const) {
    test(`"${q}" traz as faixas e os álbuns de ${artist}`, async () => {
      const r = await search(q, '&limit=50');
      expect(r.artists.map((a) => a.name), 'aba Artistas').toContain(artist);
      expect(r.albums.map((a) => a.title), 'aba Álbuns (artista do álbum)').toContain(album);
      const mine = r.tracks.filter((t) => t.artist.name === artist).map((t) => t.title);
      // todas as faixas do artista, na ordem do álbum (disco, faixa)
      expect(mine, `aba Músicas (${JSON.stringify(r.tracks.map((t) => t.title))})`).toEqual(inAlbumOrder((t) => t.artist === artist));
    });
  }

  test('"joao" (só o primeiro nome, sem acento) também traz as faixas e o álbum', async () => {
    const r = await search('joao', '&limit=50');
    expect(r.albums.map((a) => a.title)).toContain('Águas de Teste');
    expect(r.tracks.filter((t) => t.artist.name === 'João Teste').map((t) => t.title)).toEqual(inAlbumOrder((t) => t.artist === 'João Teste'));
  });

  for (const [q, album] of [['aguas de teste', 'Águas de Teste'], ['100% ondas', '100% Ondas'], ['sem capa', 'Sem Capa']] as const) {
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

  test('"Coreteza" continua achando "Correnteza" em 1º', async () => {
    const r = await search('Coreteza');
    expect(r.tracks[0]?.title).toBe('Correnteza');
  });

  test('casar pelo título vem antes de casar só pelo artista ("djanira")', async () => {
    // fixture "Djanira" é da Banda Silêncio: casa pelo título; as 4 da Djanira Sintética casam pelo artista
    const r = await search('djanira', '&limit=50');
    const titles = r.tracks.map((t) => `${t.title} (${t.artist.name})`);
    expect(titles[0], JSON.stringify(titles)).toBe('Djanira (Banda Silêncio)');
    expect(r.tracks.slice(1).map((t) => t.title), 'depois, as da Djanira Sintética na ordem do álbum')
      .toEqual(inAlbumOrder((t) => t.artist === 'Djanira Sintética'));
    expect(r.albums.map((a) => a.title)).toContain('100% Ondas');
    expect(r.artists[0]?.name).toBe('Djanira Sintética');
  });

  test('título exato vem antes do mesmo artista ("maresia" → Maresia em 1º)', async () => {
    const r = await search('maresia', '&limit=50');
    expect(r.tracks[0]?.title).toBe('Maresia');
  });
});
