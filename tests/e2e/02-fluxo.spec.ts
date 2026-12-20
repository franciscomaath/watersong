// Fluxo vertical (tarefa 8 + API 4–6): login → biblioteca → tocar → avançar na barra → próxima →
// busca → favoritar → playlist → histórico → tema claro, sem rolagem lateral em nenhuma tela.
// Desktop usa o usuário 0 e celular o usuário 1: de quebra, um não pode ver os favoritos do outro.
import { expect, test, type Page } from '@playwright/test';
import { ensureScanned, loginAs, trackByTitle, type Track } from '../support/api';
import { audioState, expectNoHorizontalScroll, isMobile, selectProfileUi, trackAudio } from './helpers';

type StreamHit = { status: number; range: string | undefined; contentRange: string | undefined; url: string };
type PlayHit = { status: number; body: { trackId: number; source: string; playedMs: number; startedAt?: string } };

function watchNetwork(page: Page) {
  const streams: StreamHit[] = [];
  const plays: PlayHit[] = [];
  page.on('response', async (r) => {
    const url = r.url();
    if (url.includes('/api/stream/')) {
      streams.push({ status: r.status(), range: r.request().headers()['range'], contentRange: r.headers()['content-range'], url });
    } else if (url.endsWith('/api/plays') && r.request().method() === 'POST') {
      plays.push({ status: r.status(), body: r.request().postDataJSON() });
    }
  });
  return { streams, plays };
}

/** O controle que o usuário de fato alcança: visível e por cima (no celular o "Agora tocando" cobre o mini player). */
async function visible(page: Page, role: Parameters<Page['getByRole']>[0], name: string | RegExp) {
  const all = page.getByRole(role, { name }).filter({ visible: true });
  await expect(all.first()).toBeVisible();
  const i = await all.evaluateAll((els) => els.findIndex((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && (hit === el || el.contains(hit));
  }));
  return all.nth(Math.max(i, 0));
}

test('fluxo vertical completo', async ({ page }, info) => {
  test.setTimeout(150_000);
  const who = info.project.name.includes('mobile') ? 1 : 0;
  const playlistName = `E2E ${info.project.name}`;

  // Preparação pela API: biblioteca escaneada e estado do usuário limpo de rodadas anteriores.
  const api = await loginAs(who);
  await ensureScanned(api);
  const correnteza: Track = await trackByTitle(api, 'Correnteza', { format: 'mp3' });
  const mare: Track = await trackByTitle(api, 'Maré Alta');
  await api.delete(`/api/favorites/${correnteza.trackKey}`);
  for (const p of (await (await api.get('/api/playlists')).json()) as { id: number; name: string }[]) {
    if (p.name.startsWith('E2E')) await api.delete(`/api/playlists/${p.id}`);
  }

  await trackAudio(page);
  const net = watchNetwork(page);
  const mobile = () => isMobile(page);

  await test.step('login', async () => {
    await selectProfileUi(page, who);
    await expectNoHorizontalScroll(page, 'início');
  });

  await test.step('navegar: Início → álbum com faixas na ordem', async () => {
    const recentes = page.getByRole('region', { name: 'Adicionados recentemente' });
    await expect(recentes).toBeVisible();
    await recentes.getByRole('link', { name: /^Águas de Teste João/ }).click(); // a cópia MP3 (a do HD é "Águas de Teste - Edição HD")
    await expect(page.getByRole('heading', { level: 1, name: 'Águas de Teste' })).toBeVisible();
    const ys: number[] = [];
    for (const t of ['Correnteza', 'Maré Alta', 'Remanso', 'Cachoeira']) {
      ys.push((await page.getByRole('button', { name: new RegExp(`^(\\d+ )?${t}.*João Teste`) }).boundingBox())!.y);
    }
    expect(ys, 'faixas na ordem do disco').toEqual([...ys].sort((a, b) => a - b));
    await expectNoHorizontalScroll(page, 'álbum');
  });

  await test.step('tocar Correnteza', async () => {
    await page.getByRole('button', { name: /^(\d+ )?Correnteza.*João Teste/ }).click();
    await expect.poll(async () => {
      const a = await audioState(page);
      return a && !a.paused && a.time > 0.3 && a.src.includes(`/api/stream/${correnteza.id}`);
    }, { message: 'o áudio começa a tocar', timeout: 15_000 }).toBe(true);
    expect(net.streams.length, 'o áudio veio de /api/stream').toBeGreaterThan(0);
    expect(net.streams.every((s) => s.status === 200 || s.status === 206), JSON.stringify(net.streams)).toBe(true);

    if (mobile()) {
      await page.getByRole('button', { name: 'Abrir Agora tocando: Correnteza' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Correnteza' })).toBeVisible();
      await expectNoHorizontalScroll(page, 'agora tocando');
    } else {
      await expect(page.getByRole('contentinfo', { name: 'Player' })).toContainText('Correnteza');
    }
  });

  await test.step('avançar na barra de progresso (seek) → Range 206', async () => {
    const bar = await visible(page, 'slider', 'Progresso da faixa');
    const box = (await bar.boundingBox())!;
    await bar.click({ position: { x: box.width * 0.75, y: box.height / 2 } });
    await expect.poll(async () => (await audioState(page))?.time ?? 0, { message: 'currentTime pula para ~6s de 8s' })
      .toBeGreaterThan(4.5);
    // o navegador pede o arquivo em pedaços: pelo menos uma resposta 206 com Content-Range válido
    const partial = net.streams.filter((s) => s.status === 206);
    expect(partial.length, `respostas do stream: ${JSON.stringify(net.streams)}`).toBeGreaterThan(0);
    for (const s of partial) expect(s.contentRange).toMatch(/^bytes \d+-\d+\/\d+$/);
  });

  await test.step('pausar e voltar a tocar', async () => {
    await (await visible(page, 'button', 'Pausar')).click();
    await expect.poll(async () => (await audioState(page))?.paused).toBe(true);
    await (await visible(page, 'button', 'Tocar')).click();
    await expect.poll(async () => (await audioState(page))?.paused).toBe(false);
  });

  await test.step('próxima faixa grava o play da anterior (played_ms)', async () => {
    await (await visible(page, 'button', 'Próxima faixa')).click();
    await expect.poll(async () => (await audioState(page))?.src ?? '').toContain(`/api/stream/${mare.id}`);
    await expect.poll(() => net.plays.find((p) => p.body.trackId === correnteza.id)?.status, { message: 'POST /api/plays de Correnteza' })
      .toBe(201);
    const play = net.plays.find((p) => p.body.trackId === correnteza.id)!;
    expect(play.body.source).toBe('album');
    expect(play.body.playedMs, 'tempo ouvido > 0').toBeGreaterThan(0);
    expect(play.body.playedMs, 'o pulo na barra não conta como ouvido').toBeLessThan(8_000);
    // pausa para a fila não andar sozinha e mudar o histórico durante o resto do teste
    await (await visible(page, 'button', 'Pausar')).click();
    // no celular o "Agora tocando" cobre a navegação: fecha para seguir
    if (mobile()) await page.getByRole('button', { name: 'Fechar Agora tocando' }).click();
  });

  await test.step('busca com erro de digitação e sem acento', async () => {
    await (await visible(page, 'link', 'Buscar')).click();
    const box = page.getByRole('searchbox');
    await box.fill('coreteza');
    const musicas = page.getByRole('region', { name: 'Músicas' });
    await expect(musicas.getByRole('button', { name: /^Correnteza/ }).first()).toBeVisible();
    const first = musicas.locator('button').first();
    await expect(first, 'Correnteza é o primeiro resultado').toContainText('Correnteza');
    await expectNoHorizontalScroll(page, 'busca');

    await box.fill('joao');
    await expect(page.getByRole('region', { name: 'Artistas' })).toContainText('João Teste');
    await box.fill('coreteza');
    await expect(musicas.getByRole('button', { name: /^Correnteza/ }).first()).toBeVisible();
  });

  await test.step('favoritar', async () => {
    // v2: MP3 (PC) e FLAC (HD) são a mesma chave; "Ao Vivo" é outra e fica fora do nome exato
    const musicas = page.getByRole('region', { name: 'Músicas' });
    const fav = musicas.getByRole('button', { name: /^(Remover Correnteza dos favoritos|Favoritar Correnteza)$/ });
    await expect(fav.first()).toBeVisible();
    const copias = await fav.count();
    for (let i = 0; i < copias; i++) await expect(fav.nth(i), 'começa sem favorito (e não herda o do outro usuário)').toHaveAttribute('aria-pressed', 'false');
    await fav.first().click();
    for (let i = 0; i < copias; i++) await expect(fav.nth(i), 'favoritar uma cópia marca as outras da mesma chave').toHaveAttribute('aria-pressed', 'true');
    const aoVivo = musicas.getByRole('button', { name: 'Favoritar Correnteza (Ao Vivo)' });
    if (await aoVivo.count()) await expect(aoVivo, '"Ao Vivo" é outra chave').toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => {
      const list = (await (await page.request.get('/api/favorites')).json()) as { trackKey: string }[];
      return list.map((f) => f.trackKey);
    }, { message: 'favorito salvo na API (pela chave)' }).toContain(correnteza.trackKey);

    await (await visible(page, 'link', 'Biblioteca')).click();
    await page.getByRole('main').getByRole('link', { name: 'Favoritos' }).click(); // a lateral do desktop também lista Favoritos
    await expect(page.getByRole('heading', { level: 1, name: 'Favoritos' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^(\d+ )?Correnteza.*João Teste/ })).toBeVisible();
    await expectNoHorizontalScroll(page, 'favoritos');
  });

  await test.step('criar playlist com a faixa, abrir e apagar', async () => {
    await page.getByRole('button', { name: 'Adicionar Correnteza a uma playlist' }).click();
    const dialog = page.getByRole('dialog').filter({ hasText: 'Adicionar à playlist' });
    await expect(dialog).toBeVisible();
    // leitor de tela precisa anunciar o título do diálogo (aria-labelledby → h2) — BUG-003
    await expect.soft(dialog, 'diálogo com nome acessível').toHaveAccessibleName('Adicionar à playlist');
    await expectNoHorizontalScroll(page, 'diálogo de playlist');
    await dialog.getByRole('textbox', { name: 'Nova playlist' }).fill(playlistName);
    await dialog.getByRole('button', { name: 'Criar' }).click();
    await expect(dialog.getByRole('status')).toContainText(playlistName);
    await dialog.getByRole('button', { name: 'Fechar' }).click();

    await (await visible(page, 'link', 'Biblioteca')).click();
    await page.getByRole('main').getByRole('link', { name: new RegExp(playlistName) }).click();
    await expect(page.getByRole('heading', { level: 1, name: playlistName })).toBeVisible();
    await expect(page.getByText('1 faixas')).toBeVisible();
    await expect(page.getByRole('button', { name: /^(\d+ )?Correnteza.*João Teste/ })).toBeVisible();
    await expectNoHorizontalScroll(page, 'playlist');

    await page.getByRole('button', { name: 'Apagar playlist' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Apagar', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Biblioteca' })).toBeVisible();
    await expect(page.getByRole('link', { name: new RegExp(playlistName) })).toHaveCount(0);
  });

  await test.step('histórico: Continuar ouvindo mostra a última faixa ouvida', async () => {
    await (await visible(page, 'link', 'Início')).click();
    const cont = page.getByRole('region', { name: 'Continuar ouvindo' });
    await expect(cont).toContainText('Correnteza');
    const recent = (await (await page.request.get('/api/plays/recent?limit=5')).json()) as { trackKey: string; source: string }[];
    expect(recent[0]).toMatchObject({ source: 'album', trackKey: correnteza.trackKey });
  });

  await test.step('tema claro em todas as telas, sem rolagem lateral', async () => {
    await page.getByRole('button', { name: 'Usar tema claro' }).filter({ visible: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const pages: [string, string][] = [
      ['/', 'Continuar ouvindo'], ['/search', 'Buscar'], ['/library', 'Biblioteca'], ['/favorites', 'Correnteza'],
      ['/now-playing', 'Nada tocando'], [`/album/${correnteza.album.id}`, 'Águas de Teste'],
    ];
    for (const [path, text] of pages) {
      await page.goto(path);
      await expect(page.getByText(text).filter({ visible: true }).first()).toBeVisible(); // Agora tocando fica fora do <main>
      await expectNoHorizontalScroll(page, `tema claro ${path}`);
    }
    await page.getByRole('button', { name: 'Usar tema escuro' }).filter({ visible: true }).click();
  });
});
