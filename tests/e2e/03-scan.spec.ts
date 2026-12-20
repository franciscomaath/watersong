// Botão "Ler biblioteca" (lote 5416988): dispara o scan pela interface, mostra o resumo e não duplica nada.
import { expect, test } from '@playwright/test';
import { anon, loginAs, scanStatus } from '../support/api';
import { manifest } from '../support/env';
import { expectAccessibleControls, expectNoHorizontalScroll, selectProfileUi } from './helpers';

test('Biblioteca: Ler biblioteca → resumo, catálogo igual', async ({ page }, info) => {
  const index: 0 | 1 = info.project.name === 'e2e-mobile' ? 1 : 0;
  const api = await loginAs(index);
  const before = (await scanStatus(api)).finishedAt;

  await selectProfileUi(page, index);
  await page.goto('/library');
  const button = page.getByRole('button', { name: 'Ler biblioteca' });
  await expect(button).toBeVisible();
  await expectAccessibleControls(page, 'biblioteca com botão de scan');

  const post = page.waitForResponse((r) => r.url().endsWith('/api/library/scan') && r.request().method() === 'POST');
  await button.click();
  expect((await post).status()).toBe(202);

  // fixtures sem mudança: nada novo, nenhum erro; o botão volta a ficar livre
  await expect(page.getByRole('status').filter({ hasText: /novas?, \d+ erros?/ })).toHaveText(/^0 novas, 0 erros\.$/, { timeout: 30_000 });
  await expect(button).toBeEnabled();
  await expectNoHorizontalScroll(page, 'biblioteca depois do scan');

  const st = await scanStatus(api);
  expect(st.finishedAt, 'um scan novo terminou').not.toBe(before);
  expect(st).toMatchObject({ state: 'idle', errors: 0, filesSeen: manifest.tracks.length, filesProcessed: 0 });
  const tracks = await (await api.get('/api/tracks?size=200')).json();
  expect(tracks.total, 'scan pela interface não duplica faixas').toBe(manifest.tracks.length);
  await api.dispose();
});

test('scan sem login → 401', async () => {
  const ctx = await anon();
  expect((await ctx.post('/api/library/scan')).status()).toBe(401);
  await ctx.dispose();
});
