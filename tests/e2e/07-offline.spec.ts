// Critérios de pronto 2 e 4 da etapa 1, na tela (o contrato 15-roots-offline cobre a API):
// com o HD "desconectado", as faixas dele somem da busca, o favorito só do HD fica "Não está neste aparelho"
// e não toca; Correnteza (MP3 no PC, FLAC no HD) continua tocando pela cópia do PC. Reconectar traz tudo de volta.
// "Desconectar" = renomear tests/.work/roots/hd; o finally sempre devolve o nome.
import { expect, test } from '@playwright/test';
import { disconnect, ensureRoot, ensureScanned, loginAs, waitRootStatus } from '../support/api';
import { sha1 } from '../support/env';
import { expectNoHorizontalScroll, selectProfileUi } from './helpers';

const AO_VIVO = sha1('simon & garfunkel|ponte sintetica ao vivo'); // só existe no HD
const CORRENTEZA = sha1('joao teste|correnteza');

test('HD fora: favorito do HD fica "Não está neste aparelho"; o de duas pastas continua tocando', async ({ page }) => {
  test.setTimeout(150_000);
  const api = await loginAs(0);
  await ensureScanned(api);
  await ensureRoot(api, 'pc');
  await ensureRoot(api, 'hd');
  for (const k of [AO_VIVO, CORRENTEZA]) expect((await api.put(`/api/favorites/${k}`)).status(), k).toBe(204);

  const reconnect = disconnect('hd');
  try {
    await waitRootStatus(api, 'hd', 'offline');
    await selectProfileUi(page, 0);
    await page.goto('/favorites');
    await expect(page.getByRole('heading', { level: 1, name: 'Favoritos' })).toBeVisible();

    await test.step('critério 4: o favorito do HD fica na lista, marcado e sem tocar', async () => {
      const off = page.locator('[data-unavailable]').filter({ hasText: 'Ponte Sintética - Ao Vivo' });
      await expect(off).toBeVisible();
      await expect(off).toContainText('Não está neste aparelho');
      await expect(off.getByRole('button', { name: /^(Tocar|\d+ )?Ponte Sintética/ })).toHaveCount(0);
      await expect(off.getByRole('button', { name: 'Remover Ponte Sintética - Ao Vivo dos favoritos' })).toBeVisible();
      await expectNoHorizontalScroll(page, 'favoritos com item fora do aparelho');
    });

    await test.step('Correnteza segue disponível pela cópia MP3 do PC', async () => {
      const row = page.getByRole('button', { name: /^(\d+ )?Correnteza.*João Teste/ });
      await expect(row).toBeVisible();
      await expect(page.locator('[data-unavailable]').filter({ hasText: /^Correnteza/ })).toHaveCount(0);
    });

    await test.step('critério 2: a busca não mostra faixas só do HD', async () => {
      await page.goto('/search');
      await page.getByRole('searchbox').fill('ponte sintetica');
      await expect(page.getByRole('region', { name: 'Músicas' }).getByRole('button', { name: /Ponte Sintética - Ao Vivo/ })).toHaveCount(0);
    });
  } finally {
    reconnect();
  }

  await test.step('reconectar: o favorito volta a ser tocável', async () => {
    await waitRootStatus(api, 'hd', 'online');
    await page.goto('/favorites');
    await expect(page.locator('[data-unavailable]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(\d+ )?Ponte Sintética - Ao Vivo/ })).toBeVisible();
  });
  for (const k of [AO_VIVO, CORRENTEZA]) await api.delete(`/api/favorites/${k}`);
});
