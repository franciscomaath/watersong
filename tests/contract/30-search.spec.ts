// Contrato §3.3 busca. Critério de pronto: "joao" acha "João"; "Coreteza" acha "Correnteza".
import { expect, test } from '@playwright/test';
import { ensureScanned, loginAs } from '../support/api';

type SearchResult = { artists: { name: string }[]; albums: { title: string }[]; tracks: { title: string; artist: { name: string } }[] };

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
