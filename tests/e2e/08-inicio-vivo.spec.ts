// Etapa 1.5 (main @ 86ddb2a): Início vivo e tocagem infinita na tela, no desktop (1366) e no celular (390).
// Roda contra uma API extra (8085) com a biblioteca do Descobrir (170 faixas de 2 s) e perfis novos;
// a tela vem de um Vite extra (5175) apontado para ela, ou da própria API no modo --packaged do qa-env.
import { expect, test, type Page, type Request } from '@playwright/test';
import { type Track } from '../support/api';
import { DISCOVER_USERS, discoverTracks, genreKeys, startDiscoverApi, startDiscoverWeb, type DiscoverApi } from '../support/discover';
import { audioState, expectAccessibleControls, expectNoHorizontalScroll, trackAudio } from './helpers';

test.describe.configure({ mode: 'serial' });

let api: DiscoverApi;
let web: { url: string; stop: () => void };
let tracks: Track[];

test.beforeAll(async () => {
  test.setTimeout(300_000);
  api = await startDiscoverApi('discover-e2e', 8085);
  web = await startDiscoverWeb(api, 5175);
  const ctx = await api.login(0);
  tracks = await discoverTracks(ctx);
  await ctx.dispose();
});

test.afterAll(() => {
  web?.stop();
  api?.stop();
});

const albumTracks = (title: string) => tracks.filter((t) => t.album.title === title).sort((a, b) => (a.trackNo ?? 0) - (b.trackNo ?? 0));
const idOf = (src: string) => Number(/\/api\/stream\/(\d+)/.exec(src)?.[1] ?? NaN);

/** Pedidos POST /api/radio/next feitos pela página (corpo já lido). */
function watchRadio(page: Page) {
  const list: { body: { seedTrackKeys: string[]; excludeTrackKeys: string[]; genre: string | null; decade: number | null; limit: number } }[] = [];
  page.on('request', (r: Request) => {
    if (r.method() === 'POST' && r.url().includes('/api/radio/next')) list.push({ body: r.postDataJSON() });
  });
  return list;
}

async function enter(page: Page, index: 0 | 1, storage: Record<string, string> = {}) {
  await trackAudio(page);
  await page.goto(`${web.url}/`);
  await expect(page.getByRole('heading', { name: 'Quem está ouvindo?' })).toBeVisible();
  await page.getByRole('button', { name: DISCOVER_USERS[index].displayName }).click();
  await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Início' })).toBeVisible();
  if (Object.keys(storage).length) {
    // preferências salvas no aparelho (o player lê ao carregar)
    await page.evaluate((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, storage);
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Início' })).toBeVisible();
  }
}

const playingId = (page: Page) => expect.poll(async () => {
  const a = await audioState(page);
  return a && !a.paused ? idOf(a.src) : null;
}, { timeout: 15_000 });

async function playAlbumFromFirst(page: Page, title: string) {
  const list = albumTracks(title);
  await page.goto(`${web.url}/album/${list[0].album.id}`);
  await page.getByRole('button', { name: new RegExp(`^(\\d+ )?${list[0].title}`) }).first().click();
  await playingId(page).toBe(list[0].id);
  return list;
}

async function openNowPlaying(page: Page) {
  await page.getByRole('button', { name: /^Abrir Agora tocando/ }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/now-playing$/);
  return page.getByRole('heading', { level: 1 }).locator('xpath=ancestor::*[contains(@class,"fixed")][1]');
}

test('perfil novo: Início com "Comece por aqui", "Tocar tudo no aleatório" e as linhas', async ({ page }) => {
  await enter(page, 0);
  await expect(page.getByRole('heading', { name: 'Comece por aqui' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Comece por aqui: tocar / })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Álbum do dia' }), 'sem nada tocado é "Comece por aqui"').toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tocar tudo no aleatório' })).toBeVisible();
  for (const h of ['Por gênero', 'Por década', 'Redescubra']) await expect(page.getByRole('heading', { name: h })).toBeVisible();
  for (const g of ['Pop', 'Rock', 'MPB', 'Funk']) await expect(page.getByRole('button', { name: `Tocar rádio: ${g}` })).toBeAttached();
  await expect(page.getByRole('button', { name: 'Tocar rádio: Blues' }), 'só 8 gêneros').toHaveCount(0);
  for (const d of ['Anos 70', 'Anos 80', '2000s', '2020s']) await expect(page.getByRole('button', { name: `Tocar rádio: ${d}` })).toBeAttached();
  await expect(page.getByRole('button', { name: 'Tocar rádio: Anos 60' }), 'anos 60 têm 9 faixas').toHaveCount(0);
  await expectNoHorizontalScroll(page, 'Início com as linhas do Descobrir');
  await expectAccessibleControls(page, 'Início com as linhas do Descobrir');

  const radio = watchRadio(page);
  await page.getByRole('button', { name: 'Tocar tudo no aleatório' }).click();
  await expect.poll(() => radio.length).toBeGreaterThan(0);
  expect(radio[0].body).toMatchObject({ seedTrackKeys: [], genre: null, decade: null });
  await playingId(page).not.toBeNull();
});

test('clicar num gênero toca só faixas daquele gênero', async ({ page }) => {
  await enter(page, 0);
  const res = page.waitForResponse((r) => r.url().includes('/api/radio/next'));
  await page.getByRole('button', { name: 'Tocar rádio: Samba' }).click();
  const response = await res;
  expect(response.request().postDataJSON()).toMatchObject({ seedTrackKeys: [], genre: 'Samba', decade: null });
  const list: Track[] = await response.json();
  expect(list.length).toBe(15);
  for (const t of list) expect(genreKeys(t.genre), `${t.title} (${t.genre})`).toContain('samba');
  const id = await playingId(page).not.toBeNull().then(async () => idOf((await audioState(page))!.src));
  expect(genreKeys(tracks.find((t) => t.id === id)!.genre), 'a faixa tocando é de Samba').toContain('samba');

  // década: mesmo caminho
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Início' }).click();
  const res70 = page.waitForResponse((r) => r.url().includes('/api/radio/next'));
  await page.getByRole('button', { name: 'Tocar rádio: Anos 70' }).click();
  const r70 = await res70;
  expect(r70.request().postDataJSON()).toMatchObject({ genre: null, decade: 1970 });
  for (const t of (await r70.json()) as Track[]) expect(t.year, t.title).toBeGreaterThanOrEqual(1970);
});

test('fila de um álbum acaba e a música continua com "Sugestões" (sem repetir, outro artista em seguida)', async ({ page }) => {
  test.setTimeout(90_000);
  await enter(page, 0);
  const radio = watchRadio(page);
  const plays: { trackId: number; source: string }[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/plays')) { try { plays.push(r.postDataJSON()); } catch { /* beacon */ } } });
  const resP = page.waitForResponse((r) => r.url().includes('/api/radio/next'));
  const album = await playAlbumFromFirst(page, 'Disco MPB 01');
  const keys = album.map((t) => t.trackKey);

  // com ≤ 2 faixas restantes, repetir desligado e o interruptor ligado, pede mais à rádio
  const res = await resP;
  const body = res.request().postDataJSON();
  expect(body.seedTrackKeys, 'semente = o que tocou (a mais recente por último)').toEqual([album[0].trackKey]);
  for (const k of keys) expect(body.excludeTrackKeys, 'a fila inteira vai em excludeTrackKeys').toContain(k);
  const suggested: Track[] = await res.json();
  expect(suggested.length).toBeGreaterThan(0);
  for (const t of suggested) expect(keys, `sugestão repete a fila: ${t.title}`).not.toContain(t.trackKey);
  expect(suggested[0].artist.name, 'logo depois do álbum vem outro artista').not.toBe(album[0].artist.name);

  // o álbum (3 × 2 s) acaba e segue tocando a primeira sugestão
  await playingId(page).toBe(suggested[0].id);
  expect(radio.length).toBeGreaterThanOrEqual(1);

  const np = await openNowPlaying(page);
  await expect(np.getByRole('switch', { name: 'Continuar com músicas parecidas' })).toHaveAttribute('aria-checked', 'true');
  await np.getByRole('button', { name: 'Fila', exact: true }).click();
  const fila = page.getByRole('complementary', { name: 'Fila de reprodução' });
  await expect(fila).toBeVisible();
  await expect(fila.getByRole('heading', { name: 'Sugestões' })).toBeVisible();
  await expectNoHorizontalScroll(page, 'fila com Sugestões');
  await page.keyboard.press('Escape');

  // o play de uma faixa da rádio vai com source "queue" (contrato §3.10)
  await expect.poll(() => plays.find((p) => suggested.some((s) => s.id === p.trackId)), { timeout: 20_000, message: 'play de uma sugestão' }).toBeTruthy();
  expect(plays.filter((p) => suggested.some((s) => s.id === p.trackId)).map((p) => p.source)).toEqual(expect.arrayContaining(['queue']));
  expect.soft(plays.filter((p) => suggested.some((s) => s.id === p.trackId) && p.source !== 'queue'), 'sugestão gravada com outra source').toEqual([]);
});

test('com o interruptor desligado o álbum acaba e para; religar volta a pedir sugestões', async ({ page }) => {
  test.setTimeout(90_000);
  await enter(page, 0, { 'ws-radio': '0', 'ws-repeat': 'off' });
  const radio = watchRadio(page);
  const album = await playAlbumFromFirst(page, 'Disco MPB 02');
  // fim da fila: para na primeira faixa, sem tocar
  await expect.poll(async () => {
    const a = await audioState(page);
    return a ? { paused: a.paused, id: idOf(a.src) } : null;
  }, { timeout: 20_000, message: 'parou no começo do álbum' }).toEqual({ paused: true, id: album[0].id });
  await page.waitForTimeout(1500);
  expect((await audioState(page))!.paused, 'continua parado').toBe(true);
  expect(radio, 'sem pedido à rádio com o interruptor desligado').toEqual([]);

  const np = await openNowPlaying(page);
  const sw = np.getByRole('switch', { name: 'Continuar com músicas parecidas' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  const req = page.waitForRequest((r) => r.url().includes('/api/radio/next'));
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  expect(await page.evaluate(() => localStorage.getItem('ws-radio')), 'salvo no aparelho').toBe('1');
  await req;
});

test('repetir "fila" tem prioridade: repete o álbum e não chama a rádio', async ({ page }) => {
  test.setTimeout(90_000);
  await enter(page, 0, { 'ws-radio': '1', 'ws-repeat': 'all' });
  const radio = watchRadio(page);
  const album = await playAlbumFromFirst(page, 'Disco MPB 03');
  // no celular o botão de repetir fica só no Agora tocando
  const where = test.info().project.name === 'e2e-mobile' ? await openNowPlaying(page) : page;
  await expect(where.getByRole('button', { name: 'Repetir: fila' }).filter({ visible: true }).first()).toBeVisible();
  await playingId(page).toBe(album[2].id);
  await playingId(page).toBe(album[0].id); // voltou ao começo
  expect(radio, 'com repetir ligado a rádio não é chamada').toEqual([]);
});

test('repetir "faixa" tem prioridade: a última faixa do álbum repete e a rádio não é chamada', async ({ page }) => {
  test.setTimeout(90_000);
  await enter(page, 0, { 'ws-radio': '1', 'ws-repeat': 'one' });
  const radio = watchRadio(page);
  const list = albumTracks('Disco MPB 04');
  const last = list[list.length - 1];
  await page.goto(`${web.url}/album/${last.album.id}`);
  await page.getByRole('button', { name: new RegExp(`^(\\d+ )?${last.title}`) }).first().click();
  await playingId(page).toBe(last.id);
  const where = test.info().project.name === 'e2e-mobile' ? await openNowPlaying(page) : page;
  await expect(where.getByRole('button', { name: 'Repetir: faixa' }).filter({ visible: true }).first()).toBeVisible();
  await page.waitForTimeout(7_000); // 3 voltas de uma faixa de 2 s
  const a = await audioState(page);
  expect(a && !a.paused ? idOf(a.src) : null, 'continua na mesma faixa').toBe(last.id);
  expect(radio, 'com repetir "faixa" a rádio não é chamada, mesmo na última faixa').toEqual([]);
});

test('com histórico: o Início troca "Comece por aqui" por "Álbum do dia"; perfil sem plays continua com "Comece por aqui"', async ({ page }) => {
  // a Ana tocou nos testes acima (plays gravados); a Bia nunca tocou
  await enter(page, 0);
  await expect(page.getByRole('heading', { name: 'Álbum do dia' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Comece por aqui' })).toHaveCount(0);
  for (const h of ['Por gênero', 'Por década', 'Redescubra']) await expect(page.getByRole('heading', { name: h })).toBeVisible();
  await expectNoHorizontalScroll(page, 'Início com histórico');

  await page.context().clearCookies();
  await page.goto(`${web.url}/`);
  await page.getByRole('button', { name: DISCOVER_USERS[1].displayName }).click();
  await expect(page.getByRole('heading', { name: 'Comece por aqui' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Álbum do dia' })).toHaveCount(0);
});
