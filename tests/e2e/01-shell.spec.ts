// Estrutura base do web (tarefa 7): login, navegação, tema, sem rolagem lateral, logout.
// Roda nos projetos e2e-desktop (1366px) e e2e-mobile (390px).
import { expect, test } from '@playwright/test';
import { env } from '../support/env';
import { expectAccessibleControls, expectNoHorizontalScroll, homeLink, isMobile, loginUi, selectProfileUi } from './helpers';

test('v2 no PC: "Quem está ouvindo?" lista os 2 perfis e entra sem senha', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Quem está ouvindo?' })).toBeVisible();
  for (const u of env.users) await expect(page.getByRole('button', { name: u.displayName })).toBeVisible();
  await expect(page.getByLabel('Senha')).toHaveCount(0);
  await expectNoHorizontalScroll(page, 'seletor de perfil');
  await selectProfileUi(page, 1);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(env.users[1].displayName);
  await expect(page.getByRole('link', { name: 'Configurações' }).first()).toBeVisible();
});

test('v2 pelo Tailscale (critério 5, parte web): só senha, sem seletor e sem Configurações', async ({ browser }, info) => {
  const ctx = await browser.newContext({ ...info.project.use, extraHTTPHeaders: { 'Tailscale-User-Login': 'qa@exemplo.test' } });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.getByLabel('Usuário')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Quem está ouvindo?' })).toHaveCount(0);
  await page.getByLabel('Usuário').fill(env.users[0].username);
  await page.getByLabel('Senha').fill(env.users[0].password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(homeLink(page)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Configurações' })).toHaveCount(0);
  await page.goto('/settings'); // a tela manda de volta para o início
  await expect(page).toHaveURL(/\/$/);
  await expect(homeLink(page)).toBeVisible();
  expect((await page.request.get('/api/settings/system')).status()).toBe(403);
  await ctx.close();
});

test('login errado mostra erro e não entra', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com usuário e senha' }).click();
  await page.getByLabel('Usuário').fill(env.users[0].username);
  await page.getByLabel('Senha').fill('senha-errada-de-proposito');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toContainText('Usuário ou senha incorretos');
  await expect(page.getByRole('navigation', { name: 'Principal' })).toHaveCount(0);
  await expectNoHorizontalScroll(page, 'login');
});

test('login → layout do tamanho de tela certo', async ({ page }) => {
  await loginUi(page, 0);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(env.users[0].displayName);
  const nav = page.getByRole('navigation', { name: 'Principal' });
  await expect(nav).toHaveCount(1); // só a navegação visível do tamanho atual
  for (const label of ['Início', 'Buscar', 'Biblioteca']) await expect(nav.getByRole('link', { name: label })).toBeVisible();

  const playerBar = page.getByRole('contentinfo', { name: 'Player' });
  if (isMobile(page)) {
    // celular: abas embaixo, sem barra lateral e sem barra do player
    const box = (await nav.boundingBox())!;
    expect(box.y + box.height).toBeGreaterThan(page.viewportSize()!.height - 2);
    await expect(playerBar).toBeHidden();
  } else {
    // desktop: navegação na lateral esquerda e barra do player embaixo
    const box = (await nav.boundingBox())!;
    expect(box.x).toBeLessThan(250);
    expect(box.y).toBeLessThan(200);
    await expect(playerBar).toBeVisible();
    await expect(playerBar).toContainText('Nada tocando');
  }
});

test('navegar pelas abas sem rolagem lateral', async ({ page }) => {
  await loginUi(page, 0);
  await expectNoHorizontalScroll(page, 'início');
  await expectAccessibleControls(page, 'início');
  const nav = page.getByRole('navigation', { name: 'Principal' });

  await nav.getByRole('link', { name: 'Buscar' }).click();
  await expect(page.getByRole('heading', { name: 'Buscar', level: 1 })).toBeVisible();
  await expectNoHorizontalScroll(page, 'buscar');

  await nav.getByRole('link', { name: 'Biblioteca' }).click();
  await expect(page.getByRole('heading', { name: 'Biblioteca', level: 1 })).toBeVisible();
  for (const chip of ['Playlists', 'Álbuns', 'Artistas']) {
    await page.getByRole('group', { name: 'Filtrar biblioteca' }).getByRole('button', { name: chip }).click();
    await expectNoHorizontalScroll(page, `biblioteca/${chip}`);
  }
  await expectAccessibleControls(page, 'biblioteca');

  await page.goto('/now-playing');
  await expectNoHorizontalScroll(page, 'agora tocando (vazio)');
});

test('tema claro: troca na hora e continua depois de recarregar', async ({ page }) => {
  await loginUi(page, 0);
  const html = page.locator('html');
  // começa sempre do escuro (padrão do protótipo)
  await expect(html).not.toHaveAttribute('data-theme', 'light');
  const bgDark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  await page.getByRole('button', { name: 'Usar tema claro' }).click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  const bgLight = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bgLight, 'o fundo muda de cor no tema claro').not.toBe(bgDark);

  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'Usar tema escuro' })).toBeVisible();
  await expectNoHorizontalScroll(page, 'tema claro');

  await page.getByRole('button', { name: 'Usar tema escuro' }).click();
  await expect(html).not.toHaveAttribute('data-theme', 'light');
});

test('sair volta para o seletor de perfil e a sessão acaba', async ({ page }) => {
  await loginUi(page, 0);
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('heading', { name: 'Quem está ouvindo?' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Quem está ouvindo?' })).toBeVisible();
  const me = await page.request.get('/api/me');
  expect(me.status()).toBe(401);
});

test('PWA: manifest com o tipo certo (BUG-004)', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  test.skip(res.status() === 404, 'o Vite de desenvolvimento não gera o manifest; rodar contra o compose (nginx)');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toMatch(/^application\/manifest\+json/);
  const m = await res.json();
  expect(m.name ?? m.short_name).toBeTruthy();
  expect(m.display).toBe('standalone');
  expect((m.icons as { sizes: string }[]).map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
});
