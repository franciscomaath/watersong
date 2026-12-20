// Busca pelo nome do artista (relato do Francisco: "iron maiden" achava o artista, mas Músicas e Álbuns vinham vazias).
// Contrato §3.3, main 9ca9740: álbuns casam pelo artista do álbum; faixas pelo artista ou pelo título do álbum.
import { expect, test } from '@playwright/test';
import { ensureScanned, loginAs } from '../support/api';
import { expectAccessibleControls, expectNoHorizontalScroll, isMobile, selectProfileUi } from './helpers';

test('buscar "joao teste": filtros Músicas e Álbuns mostram resultados', async ({ page }) => {
  await ensureScanned(await loginAs(0));
  await selectProfileUi(page, 0);
  await page.getByRole('navigation', { name: 'Principal' }).filter({ visible: true }).getByRole('link', { name: 'Buscar' }).click();
  await page.getByRole('searchbox').fill('joao teste');

  const filtro = page.getByRole('group', { name: 'Filtrar resultados' });
  const musicas = page.getByRole('region', { name: 'Músicas' });
  const albuns = page.getByRole('region', { name: 'Álbuns' });
  const artistas = page.getByRole('region', { name: 'Artistas' });
  const faixas = ['Correnteza', 'Maré Alta', 'Remanso', 'Cachoeira'];

  await test.step('Tudo: as três seções', async () => {
    await expect(artistas).toContainText('João Teste');
    await expect(albuns.getByRole('link', { name: /^Águas de Teste João/ })).toBeVisible();
    for (const t of faixas) await expect(musicas.getByRole('button', { name: new RegExp(`^(\\d+ )?${t}.*João Teste`) }).first()).toBeVisible();
    await expect(albuns.getByRole('link', { name: /^Águas de Teste - Edição HD/ }), 'v2: o álbum do HD também').toBeVisible();
    await expectNoHorizontalScroll(page, 'busca por artista (Tudo)');
  });

  await test.step('Músicas: as 4 faixas do artista, na ordem do álbum', async () => {
    await filtro.getByRole('button', { name: 'Músicas' }).click();
    await expect(filtro.getByRole('button', { name: 'Músicas' })).toHaveAttribute('aria-pressed', 'true');
    await expect(albuns).toHaveCount(0);
    await expect(artistas).toHaveCount(0);
    const ys: number[] = [];
    for (const t of faixas) {
      // v2: Correnteza tem a cópia FLAC do HD e a "(Ao Vivo)"; vale a primeira de cada título
      const row = musicas.getByRole('button', { name: new RegExp(`^(\\d+ )?${t}.*João Teste`) }).first();
      await expect(row).toBeVisible();
      ys.push((await row.boundingBox())!.y);
    }
    expect(ys, 'ordem do álbum').toEqual([...ys].sort((a, b) => a - b));
    await expectNoHorizontalScroll(page, 'busca por artista (Músicas)');
    await expectAccessibleControls(page, 'busca por artista (Músicas)');
  });

  await test.step('Álbuns: o álbum do artista, e ele abre', async () => {
    await filtro.getByRole('button', { name: 'Álbuns' }).click();
    await expect(filtro.getByRole('button', { name: 'Álbuns' })).toHaveAttribute('aria-pressed', 'true');
    await expect(musicas).toHaveCount(0);
    await expect(albuns.getByRole('link', { name: /^Águas de Teste João/ })).toBeVisible();
    await expectNoHorizontalScroll(page, 'busca por artista (Álbuns)');
    await albuns.getByRole('link', { name: /^Águas de Teste João/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Águas de Teste' })).toBeVisible();
  });

  await test.step('título antes de artista na tela ("djanira")', async () => {
    await page.goBack();
    const box = page.getByRole('searchbox');
    await box.fill('djanira');
    await filtro.getByRole('button', { name: 'Músicas' }).click();
    // a faixa "Djanira" (Banda Silêncio, casa pelo título) vem antes das da Djanira Sintética (casam pelo artista)
    const titulo = musicas.getByRole('button', { name: /^(\d+ )?Djanira.*Banda Silêncio/ });
    // v2: há duas "Onda Longa" (uma com "; Banda Silêncio" no artista); vale a primeira
    const artista = musicas.getByRole('button', { name: /^(\d+ )?Onda Longa.*Djanira Sintética/ }).first();
    await expect(titulo).toBeVisible();
    await expect(artista).toBeVisible();
    expect((await titulo.boundingBox())!.y, 'título antes de artista').toBeLessThan((await artista.boundingBox())!.y);
    if (isMobile(page)) await expectNoHorizontalScroll(page, 'busca "djanira" no celular');
  });
});
