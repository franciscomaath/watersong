// Estrutura base do web (tarefa 7): login, navegação, tema, sem rolagem lateral, logout.
// Roda nos projetos e2e-desktop (1366px) e e2e-mobile (390px).
import { expect, test } from '@playwright/test';
import { env } from '../support/env';
import { anon, listProfiles, loginAs, profileId, setPin } from '../support/api';
import { expectAccessibleControls, expectNoHorizontalScroll, homeLink, isMobile, pinField, selectProfileUi, typePin } from './helpers';

// Contrato §3.1 (2026-12-20): sem senha. Seletor local e remoto; PIN opcional de 4 dígitos pedido só no remoto.
// Ana (users[0]) tem PIN, Bia (users[1]) não.
const TAILSCALE = { 'Tailscale-User-Login': 'qa@exemplo.test' };

test('v2 no PC: "Quem está ouvindo?" lista os 2 perfis; nem o perfil com PIN pede PIN', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Quem está ouvindo?' })).toBeVisible();
  for (const u of env.users) await expect(page.getByRole('button', { name: u.displayName })).toBeVisible();
  await expect(page.getByLabel(/senha/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /usuário e senha/i })).toHaveCount(0);
  await expectNoHorizontalScroll(page, 'seletor de perfil');
  await page.getByRole('button', { name: env.users[0].displayName }).click(); // Ana tem PIN
  await expect(homeLink(page)).toBeVisible();
  await expect(pinField(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(env.users[0].displayName);
  await expect(page.getByRole('link', { name: 'Configurações' }).first()).toBeVisible();
});

test('v2 pelo Tailscale (critério 5, parte web): seletor, perfil sem PIN entra direto, sem Configurações', async ({ browser }, info) => {
  const ctx = await browser.newContext({ ...info.project.use, extraHTTPHeaders: TAILSCALE });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Quem está ouvindo?' })).toBeVisible();
  for (const u of env.users) await expect(page.getByRole('button', { name: u.displayName })).toBeVisible();
  await expect(page.getByLabel(/senha/i)).toHaveCount(0);
  await page.getByRole('button', { name: env.users[1].displayName }).click(); // Bia: sem PIN
  await expect(homeLink(page)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Configurações' })).toHaveCount(0);
  await page.goto('/settings'); // a tela manda de volta para o início
  await expect(page).toHaveURL(/\/$/);
  await expect(homeLink(page)).toBeVisible();
  expect((await page.request.get('/api/settings/system')).status()).toBe(403);
  await ctx.close();
});

const wrongPin = (pin: string | null) => (pin === '0000' ? '1111' : '0000');

test.describe('PIN pelo Tailscale (Ana tem PIN)', () => {
  test.describe.configure({ mode: 'serial' });
  // o bloqueio é por perfil e fica na memória da API: zera antes e depois pelo PC
  const resetAna = async () => {
    const ctx = await loginAs(1); // Bia no PC (local)
    await setPin(ctx, await profileId(0), env.users[0].pin);
    await ctx.dispose();
  };
  test.beforeEach(resetAna);
  test.afterAll(resetAna);

  test('PIN errado mostra "PIN incorreto", limpa o campo e não entra; o certo entra', async ({ browser }, info) => {
    const ctx = await browser.newContext({ ...info.project.use, extraHTTPHeaders: TAILSCALE });
    const page = await ctx.newPage();
    const ana = env.users[0];
    await page.goto('/');
    await page.getByRole('button', { name: ana.displayName }).click();
    await expect(page.getByRole('heading', { name: `Olá, ${ana.displayName}` })).toBeVisible();
    await expect(pinField(page)).toBeFocused(); // o teclado numérico abre sozinho
    await expect(pinField(page)).toHaveAttribute('inputmode', 'numeric');
    await expect(homeLink(page)).toHaveCount(0);
    await expectNoHorizontalScroll(page, 'PIN');
    await expectAccessibleControls(page, 'PIN');
    await typePin(page, wrongPin(ana.pin));
    await expect(page.getByRole('alert')).toContainText('PIN incorreto');
    await expect(pinField(page)).toHaveValue('');
    await expect(pinField(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('navigation', { name: 'Principal' })).toHaveCount(0);
    await typePin(page, ana.pin!); // acerto zera a contagem do bloqueio
    await expect(homeLink(page)).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(ana.displayName);
    await ctx.close();
  });

  test('"Trocar de perfil" volta ao seletor', async ({ browser }, info) => {
    const ctx = await browser.newContext({ ...info.project.use, extraHTTPHeaders: TAILSCALE });
    const page = await ctx.newPage();
    await page.goto('/');
    await page.getByRole('button', { name: env.users[0].displayName }).click();
    await page.getByRole('button', { name: 'Trocar de perfil' }).click();
    await expect(page.getByRole('heading', { name: 'Quem está ouvindo?' })).toBeVisible();
    await ctx.close();
  });

  test('5 PINs errados: a tela avisa para esperar e trava o campo; no PC a Ana continua entrando', async ({ browser, page }, info) => {
    const ctx = await browser.newContext({ ...info.project.use, extraHTTPHeaders: TAILSCALE });
    const phone = await ctx.newPage();
    const ana = env.users[0];
    await phone.goto('/');
    await phone.getByRole('button', { name: ana.displayName }).click();
    for (let i = 0; i < 5; i++) {
      await typePin(phone, wrongPin(ana.pin));
      await expect(phone.getByRole('alert')).toContainText('PIN incorreto');
      await expect(pinField(phone)).toHaveValue('');
    }
    await typePin(phone, ana.pin!); // 6ª tentativa, mesmo certa → 429
    await expect(phone.getByRole('alert')).toContainText(/Muitas tentativas\. Tente de novo em [1-5] min\./);
    await expect(pinField(phone)).toBeDisabled();
    await expect(homeLink(phone)).toHaveCount(0);
    await expectNoHorizontalScroll(phone, 'PIN bloqueado');
    await ctx.close();

    await selectProfileUi(page, 0); // no PC nunca bloqueia
    await expect(page.getByRole('heading', { level: 1 })).toContainText(ana.displayName);
  });
});

test('Configurações → Perfis: definir, trocar e tirar o PIN da Bia pela tela', async ({ page }) => {
  const bia = env.users[1];
  const biaId = await profileId(1);
  const hasPin = async () => (await listProfiles()).find((p) => p.id === biaId)!.hasPin;
  try {
    await selectProfileUi(page, 0);
    await page.goto('/settings');
    const perfis = page.getByRole('region', { name: 'Perfis' });
    await expect(perfis).toContainText('O PIN de 4 dígitos é pedido só quando alguém abre o Watersong pelo celular.');
    await expect(perfis.getByRole('button', { name: `Tirar PIN de ${bia.displayName}` })).toHaveCount(0);

    await perfis.getByRole('button', { name: `Definir PIN de ${bia.displayName}` }).click();
    const dialog = page.getByRole('dialog', { name: `Definir PIN de ${bia.displayName}` });
    const field = dialog.getByLabel('Novo PIN (4 dígitos)');
    await field.fill('12');
    await dialog.getByRole('button', { name: 'Salvar PIN' }).click();
    await expect(dialog.getByRole('alert')).toContainText('O PIN tem exatamente 4 dígitos.');
    expect(await hasPin()).toBe(false);
    await field.fill('2468');
    await dialog.getByRole('button', { name: 'Salvar PIN' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(perfis.getByRole('status')).toContainText(`PIN de ${bia.displayName} salvo.`);
    expect(await hasPin()).toBe(true);

    await perfis.getByRole('button', { name: `Trocar PIN de ${bia.displayName}` }).click();
    const dialog2 = page.getByRole('dialog', { name: `Trocar PIN de ${bia.displayName}` });
    await dialog2.getByLabel('Novo PIN (4 dígitos)').fill('1357');
    await dialog2.getByRole('button', { name: 'Salvar PIN' }).click();
    await expect(dialog2).toHaveCount(0);
    const phone = await anon(TAILSCALE);
    expect((await phone.post('/api/auth/select', { data: { userId: biaId, pin: '1357' } })).status()).toBe(200);
    await phone.dispose();

    await perfis.getByRole('button', { name: `Tirar PIN de ${bia.displayName}` }).click();
    await expect(perfis.getByRole('status')).toContainText(`PIN de ${bia.displayName} removido.`);
    await expect(perfis.getByRole('button', { name: `Definir PIN de ${bia.displayName}` })).toBeVisible();
    expect(await hasPin()).toBe(false);
    await expectNoHorizontalScroll(page, 'Configurações → Perfis');
  } finally {
    const ctx = await loginAs(0);
    await setPin(ctx, biaId, null);
    await ctx.dispose();
  }
});

test('login → layout do tamanho de tela certo', async ({ page }) => {
  await selectProfileUi(page, 0);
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
  await selectProfileUi(page, 0);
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
  await selectProfileUi(page, 0);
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
  await selectProfileUi(page, 0);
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
