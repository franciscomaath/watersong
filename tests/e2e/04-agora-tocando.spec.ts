// "Agora tocando" com o fundo inert (BUG-005 / 71ebac7): o fundo some do teclado e do leitor de tela,
// os controles da camada funcionam, a Fila abre por cima e toca, e tudo volta ao fechar.
import { expect, test, type Page } from '@playwright/test';
import { loginAs, trackByTitle, type Track } from '../support/api';
import { audioState, expectAccessibleControls, expectNoHorizontalScroll, isMobile, loginUi, trackAudio } from './helpers';

const playing = (page: Page, id: number) => expect.poll(async () => {
  const a = await audioState(page);
  return !!a && !a.paused && a.src.includes(`/api/stream/${id}`);
}, { message: `tocando a faixa ${id}` }).toBe(true);

test('Agora tocando: fundo inert, controles, Fila e volta', async ({ page }, info) => {
  test.setTimeout(90_000);
  const index: 0 | 1 = info.project.name === 'e2e-mobile' ? 1 : 0;
  const api = await loginAs(index);
  const correnteza: Track = await trackByTitle(api, 'Correnteza');
  const mare: Track = await trackByTitle(api, 'Maré Alta');
  const ondas: Track = await trackByTitle(api, 'Ressaca'); // álbum "100% Ondas", da Djanira
  await api.dispose();

  await trackAudio(page);
  // a camada do Agora tocando: primeiro ancestral fixo do título
  const np = page.getByRole('heading', { level: 1 }).locator('xpath=ancestor::*[contains(@class,"fixed")][1]');
  await loginUi(page, index);

  await test.step('álbum: alvos ≥ 44px (link do artista na frase fica de fora)', async () => {
    await page.goto(`/album/${ondas.album.id}`);
    await expect(page.getByRole('main').getByRole('link', { name: 'Djanira Sintética' })).toBeVisible();
    await expectAccessibleControls(page, 'álbum 100% Ondas');
  });

  await test.step('tocar e abrir o Agora tocando', async () => {
    await page.goto(`/album/${correnteza.album.id}`);
    await page.getByRole('button', { name: /^(\d+ )?Correnteza.*João Teste/ }).click();
    await playing(page, correnteza.id);
    await page.getByRole('button', { name: isMobile(page) ? 'Abrir Agora tocando: Correnteza' : 'Abrir Agora tocando' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Correnteza' })).toBeVisible();
    await expect(page).toHaveURL(/\/now-playing$/);
  });

  await test.step('fundo inert: fora da árvore de acessibilidade e do Tab', async () => {
    const bg = await page.evaluate(() => ({
      main: !!document.querySelector('main')?.closest('[inert]'),
      nav: !!document.querySelector('nav[aria-label="Principal"]')?.closest('[inert]'),
      footer: !!document.querySelector('footer[aria-label="Player"]')?.closest('[inert]'),
    }));
    expect(bg).toEqual({ main: true, nav: true, footer: true });
    // árvore de acessibilidade do próprio Chrome (o motor de papéis do Playwright não considera inert)
    const cdp = await page.context().newCDPSession(page);
    const { nodes } = await cdp.send('Accessibility.getFullAXTree') as { nodes: { ignored: boolean; role?: { value: string }; name?: { value: string } }[] };
    const exposed = (role: string, name: string) =>
      nodes.filter((n) => !n.ignored && n.role?.value === role && n.name?.value === name).length;
    expect(exposed('navigation', 'Principal'), 'nav do fundo exposta ao leitor de tela').toBe(0);
    expect(exposed('button', 'Pausar'), 'só o Pausar da camada').toBe(1);
    expect(exposed('heading', 'Correnteza'), 'título da camada exposto').toBe(1);
    await cdp.detach();
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      const escaped = await page.evaluate(() => !!document.activeElement?.closest('[inert]'));
      expect(escaped, `Tab ${i + 1} caiu no fundo inert`).toBe(false);
    }
    await expectAccessibleControls(page, 'agora tocando');
    await expectNoHorizontalScroll(page, 'agora tocando');
  });

  await test.step('controles da camada funcionam', async () => {
    await np.getByRole('button', { name: 'Pausar' }).click();
    await expect.poll(async () => (await audioState(page))?.paused).toBe(true);
    await np.getByRole('button', { name: 'Tocar' }).click();
    await playing(page, correnteza.id);
    const bar = np.getByRole('slider', { name: 'Progresso da faixa' });
    const box = (await bar.boundingBox())!;
    expect(box.height, 'barra com 44px de área de toque').toBeGreaterThanOrEqual(43.5);
    await bar.click({ position: { x: box.width * 0.5, y: box.height / 2 } });
    await expect.poll(async () => (await audioState(page))?.time ?? 0).toBeGreaterThan(3);
  });

  await test.step('Fila abre por cima, toca a escolhida e fecha com Esc', async () => {
    await np.getByRole('button', { name: 'Fila', exact: true }).click();
    const fila = page.getByRole('complementary', { name: 'Fila de reprodução' });
    await expect(fila).toBeVisible();
    await expect(fila).not.toHaveAttribute('inert');
    await expect(fila).toContainText('Maré Alta');
    await expectNoHorizontalScroll(page, 'fila');
    await fila.getByRole('button', { name: /Maré Alta/ }).click();
    await playing(page, mare.id);
    await expect(page.getByRole('heading', { level: 1, name: 'Maré Alta' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('complementary', { name: 'Fila de reprodução' })).toHaveCount(0); // aria-hidden + inert
    // Esc fecha só a camada de cima (a Fila); o Agora tocando continua (BUG-007)
    await expect.soft(page.getByRole('heading', { level: 1, name: 'Maré Alta' }), 'Esc na Fila não pode fechar o Agora tocando').toBeVisible();
  });

  await test.step('fechar devolve o fundo', async () => {
    const close = page.getByRole('button', { name: 'Fechar Agora tocando' });
    if (await close.count()) await close.click();
    await expect(page).not.toHaveURL(/\/now-playing$/);
    expect(await page.evaluate(() => document.querySelectorAll('[inert]:not(aside[aria-label="Fila de reprodução"])').length)).toBe(0);
    const pause = page.getByRole('button', { name: 'Pausar' }).filter({ visible: true });
    await expect(pause).toHaveCount(1);
    await pause.click();
    await expect.poll(async () => (await audioState(page))?.paused).toBe(true);
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Início' }).click();
    await expect(page.getByRole('heading', { name: /Continuar ouvindo|Adicionados recentemente/ }).first()).toBeVisible();
    await expectAccessibleControls(page, 'início depois do Agora tocando');
  });

  if (!isMobile(page)) {
    await test.step('desktop: Fila pela barra do player', async () => {
      const btn = page.getByRole('contentinfo', { name: 'Player' }).getByRole('button', { name: 'Fila' });
      await btn.click();
      await expect(btn).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('complementary', { name: 'Fila de reprodução' })).toBeVisible();
      await page.getByRole('button', { name: 'Fechar fila' }).click();
      await expect(btn).toHaveAttribute('aria-pressed', 'false');
    });
  }
});
