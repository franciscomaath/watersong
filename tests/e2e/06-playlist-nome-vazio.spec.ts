// BUG-009 (relato do Francisco): "Criar" playlist com o nome vazio não fazia nada e não avisava.
// Correção (main e2a4592): NewPlaylistForm, na Biblioteca e no diálogo do "+", foca o campo e mostra
// "Digite um nome para a playlist" (role=alert, aria-invalid).
import { expect, test, type APIRequestContext, type Locator } from '@playwright/test';
import { ensureScanned, loginAs, trackByTitle } from '../support/api';
import { expectAccessibleControls, expectNoHorizontalScroll, isMobile, selectProfileUi } from './helpers';

type Pl = { id: number; name: string; trackCount: number };
const AVISO = 'Digite um nome para a playlist';

async function cleanup(api: APIRequestContext) {
  for (const p of (await (await api.get('/api/playlists')).json()) as Pl[]) {
    if (p.name.startsWith('BUG009')) await api.delete(`/api/playlists/${p.id}`);
  }
}

/** Nome vazio e só espaços: não cria, foca o campo, aria-invalid e o aviso; digitar limpa o aviso. */
async function expectEmptyNameBlocked(scope: Locator, field: Locator, api: APIRequestContext) {
  const before = ((await (await api.get('/api/playlists')).json()) as Pl[]).length;
  for (const value of ['', '   ']) {
    await field.fill(value);
    await scope.getByRole('button', { name: 'Criar' }).click();
    await expect(scope.getByRole('alert'), `nome "${value}"`).toHaveText(AVISO);
    await expect(field, 'o campo recebe o foco').toBeFocused();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field, 'o aviso fica ligado ao campo (leitor de tela)').toHaveAccessibleDescription(AVISO);
  }
  expect(((await (await api.get('/api/playlists')).json()) as Pl[]).length, 'nome vazio não cria playlist').toBe(before);
  await field.fill('B');
  await expect(scope.getByRole('alert')).toHaveCount(0);
  await expect(field).toHaveAttribute('aria-invalid', 'false');
}

test('Biblioteca: nome vazio avisa; com nome, aparece na hora na lista e na lateral', async ({ page }, info) => {
  const who = isMobile(page) ? 1 : 0;
  const api = await loginAs(who);
  await ensureScanned(api);
  await cleanup(api);
  const name = `BUG009 Biblioteca ${info.project.name}`;

  await selectProfileUi(page, who);
  await page.getByRole('navigation', { name: 'Principal' }).filter({ visible: true }).getByRole('link', { name: 'Biblioteca' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Biblioteca' })).toBeVisible();
  const main = page.getByRole('main');
  const field = main.getByRole('textbox', { name: 'Nome da nova playlist' });

  await test.step('nome vazio e só espaços', async () => {
    await expectEmptyNameBlocked(main, field, api);
    await expectNoHorizontalScroll(page, 'biblioteca com o aviso');
    await expectAccessibleControls(page, 'biblioteca com o aviso');
  });

  await test.step('com nome: aparece na hora (sem recarregar) e o campo limpa', async () => {
    await field.fill(name);
    await main.getByRole('button', { name: 'Criar' }).click();
    await expect(main.getByRole('link', { name: new RegExp(name) })).toBeVisible();
    await expect(field).toHaveValue('');
    if (!isMobile(page)) {
      const lateral = page.locator('aside').filter({ has: page.getByRole('heading', { name: 'Playlists' }) });
      await expect(lateral.getByRole('link', { name: new RegExp(name) }), 'lateral do desktop').toBeVisible();
    }
    const list = (await (await api.get('/api/playlists')).json()) as Pl[];
    expect(list.filter((p) => p.name === name), 'criada uma vez só').toHaveLength(1);
    await expectNoHorizontalScroll(page, 'biblioteca com a playlist nova');
  });
  await cleanup(api);
});

test('Diálogo do "+": nome vazio avisa; com nome, cria e adiciona a faixa', async ({ page }, info) => {
  const who = isMobile(page) ? 1 : 0;
  const api = await loginAs(who);
  await ensureScanned(api);
  await cleanup(api);
  const correnteza = await trackByTitle(api, 'Correnteza', { format: 'mp3' });
  const name = `BUG009 Dialogo ${info.project.name}`;

  await selectProfileUi(page, who);
  await page.goto(`/album/${correnteza.album.id}`);
  await page.getByRole('button', { name: 'Adicionar Correnteza a uma playlist' }).click();
  const dialog = page.getByRole('dialog', { name: 'Adicionar à playlist' });
  await expect(dialog).toBeVisible();
  const field = dialog.getByRole('textbox', { name: 'Nova playlist' });

  await test.step('nome vazio e só espaços', async () => {
    await expectEmptyNameBlocked(dialog, field, api);
    await expect(dialog, 'o diálogo continua aberto').toBeVisible();
    await expectNoHorizontalScroll(page, 'diálogo com o aviso');
  });

  await test.step('com nome: cria e adiciona Correnteza', async () => {
    await field.fill(name);
    await dialog.getByRole('button', { name: 'Criar' }).click();
    await expect(dialog.getByRole('status')).toContainText(`Adicionada a "${name}"`);
    const pl = ((await (await api.get('/api/playlists')).json()) as Pl[]).filter((p) => p.name === name);
    expect(pl, 'criada uma vez só').toHaveLength(1);
    // v2: itens guardam a chave lógica (trackKey) e resolvem para uma cópia local
    const full = (await (await api.get(`/api/playlists/${pl[0].id}`)).json()) as { items: { trackKey: string; available: boolean }[] };
    expect(full.items.map((t) => t.trackKey), 'a faixa foi adicionada').toEqual([correnteza.trackKey]);
    expect(full.items[0].available).toBe(true);
    await dialog.getByRole('button', { name: 'Fechar' }).click();
  });
  await cleanup(api);
});
